# backend/tests/test_market.py
import pytest
from unittest.mock import patch


async def _mock_quotes(tickers):
    return {t: {"price": 100.0, "day_change_pct": 1.0} for t in tickers}


@pytest.mark.asyncio
async def test_prices_requires_auth(client):
    resp = await client.get("/api/v1/market/prices")
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_prices_empty(paid_client):
    with patch("routers.market.get_batch_quotes", side_effect=_mock_quotes):
        resp = await paid_client.get("/api/v1/market/prices")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_metrics_two_cards_no_fake_cash(paid_client):
    """Metrics returns Total Value + Day Return. 'Cash Available' was removed
    because it was a hardcoded fake number — it must never come back."""
    with patch("routers.market.get_batch_quotes", side_effect=_mock_quotes):
        resp = await paid_client.get("/api/v1/market/metrics")
    assert resp.status_code == 200
    labels = [m["label"] for m in resp.json()]
    assert labels == ["Total Value", "Day Return"]
    assert "Cash Available" not in labels
