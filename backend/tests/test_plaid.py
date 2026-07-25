# backend/tests/test_plaid.py
from unittest.mock import patch

from models import LinkedBroker


@patch("routers.plaid.fetch_holdings", return_value=[])
@patch("routers.plaid.encrypt_token", side_effect=lambda t: f"enc:{t}")
@patch("routers.plaid.exchange_public_token")
async def test_exchange_same_item_id_different_user_is_conflict(
    mock_exchange, mock_encrypt, mock_holdings, db_session, paid_client, paid_user,
):
    """
    Two different Zenith users completing Plaid Link for the same underlying
    item_id (shared Sandbox credentials, or a real joint account) must never
    result in one user's request silently overwriting the other's linked
    broker — that would move a stranger's access token and holdings sync
    onto an account they don't control.
    """
    from httpx import AsyncClient, ASGITransport
    from database import get_db
    from main import app
    from services.auth import create_access_token as make_token
    from tests.conftest import _create_user

    mock_exchange.return_value = {"access_token": "raw-token-A", "item_id": "shared-item-id"}
    resp1 = await paid_client.post(
        "/api/v1/plaid/exchange",
        json={"public_token": "pt-a", "institution_id": "ins_1", "institution_name": "Fidelity"},
    )
    assert resp1.status_code == 200

    other_user = await _create_user(db_session, "paid2@test.app", "operator")
    other_token = make_token(other_user.id, other_user.email)

    async def override_get_db():
        yield db_session
    app.dependency_overrides[get_db] = override_get_db

    mock_exchange.return_value = {"access_token": "raw-token-B", "item_id": "shared-item-id"}
    async with AsyncClient(
        transport=ASGITransport(app=app),
        base_url="http://test",
        headers={"Authorization": f"Bearer {other_token}"},
    ) as other_client:
        resp2 = await other_client.post(
            "/api/v1/plaid/exchange",
            json={"public_token": "pt-b", "institution_id": "ins_1", "institution_name": "Fidelity"},
        )

    assert resp2.status_code == 409

    from sqlalchemy import select
    result = await db_session.execute(
        select(LinkedBroker).where(LinkedBroker.item_id == "shared-item-id")
    )
    broker = result.scalar_one()
    assert broker.user_id == paid_user.id
    assert broker.access_token_enc == "enc:raw-token-A"
