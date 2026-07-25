# backend/routers/plaid.py
# NOTE: no `from __future__ import annotations` here — string annotations break
# FastAPI body-param resolution through slowapi's @limiter.limit wrapper
# (ExchangeRequest gets demoted to a query param -> every request 422s).
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Request
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user, require_paid_user
from limiter import limiter
from models import LinkedBroker, Position, User
from services.plaid import (
    create_link_token,
    encrypt_token,
    exchange_public_token,
    fetch_holdings,
)

router = APIRouter(prefix="/plaid", tags=["plaid"])


class ExchangeRequest(BaseModel):
    public_token: str
    institution_id: str
    institution_name: str


class BrokerOut(BaseModel):
    id: int
    institution_name: str
    last_synced_at: Optional[datetime]

    model_config = {"from_attributes": True}


@router.post("/link-token")
@limiter.limit("10/minute")
async def get_link_token(
    request: Request,
    current_user: User = Depends(require_paid_user),
):
    """Create a Plaid Link token so the frontend can open the Plaid widget."""
    try:
        link_token = create_link_token(current_user.id)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Plaid error: {exc}")
    return {"link_token": link_token}


@router.post("/exchange")
@limiter.limit("10/minute")
async def exchange_token(
    request: Request,
    body: ExchangeRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_paid_user),
):
    """
    After user completes Plaid Link, exchange the public_token for a
    permanent access_token, encrypt it, and sync the user's holdings.
    """
    try:
        result = exchange_public_token(body.public_token)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Plaid exchange failed: {exc}")

    access_token_enc = encrypt_token(result["access_token"])
    item_id = result["item_id"]

    # Upsert linked broker — scoped to this user. item_id alone isn't a safe
    # match key: if it ever collided with another user's linked broker (Plaid
    # Sandbox test credentials, or a real shared/joint account), an unscoped
    # lookup would overwrite that other user's access token and resync their
    # positions under this request instead of the caller's.
    existing = await db.execute(
        select(LinkedBroker).where(
            LinkedBroker.item_id == item_id,
            LinkedBroker.user_id == current_user.id,
        )
    )
    broker = existing.scalar_one_or_none()
    if broker:
        broker.access_token_enc = access_token_enc
        broker.institution_name = body.institution_name
    else:
        # item_id is globally unique — if it's already linked under a
        # different user, this is a real conflict (shared/joint account
        # linked from two Zenith logins), not something to silently merge.
        other_owner = await db.execute(
            select(LinkedBroker).where(LinkedBroker.item_id == item_id)
        )
        if other_owner.scalar_one_or_none():
            raise HTTPException(
                status_code=409,
                detail="This account is already linked to a different Zenith account.",
            )
        broker = LinkedBroker(
            user_id=current_user.id,
            institution_id=body.institution_id,
            institution_name=body.institution_name,
            access_token_enc=access_token_enc,
            item_id=item_id,
        )
        db.add(broker)

    await db.flush()

    # Immediately sync holdings into positions table. Don't fail the link if
    # holdings aren't ready yet (e.g. Plaid PRODUCT_NOT_READY right after Link);
    # the user can re-sync from the Brokers page.
    try:
        await _sync_holdings(broker, db)
    except Exception:
        await db.commit()
        return {"detail": f"Linked {body.institution_name}. Holdings sync pending — try Sync in a moment."}
    await db.commit()

    return {"detail": f"Linked {body.institution_name} and synced holdings."}


@router.post("/sync/{broker_id}")
@limiter.limit("5/minute")
async def sync_broker(
    request: Request,
    broker_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_paid_user),
):
    """Manually re-sync holdings for a specific linked broker."""
    result = await db.execute(
        select(LinkedBroker).where(
            LinkedBroker.id == broker_id,
            LinkedBroker.user_id == current_user.id,
        )
    )
    broker = result.scalar_one_or_none()
    if not broker:
        raise HTTPException(status_code=404, detail="Broker not found")

    try:
        await _sync_holdings(broker, db)
        await db.commit()
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Sync failed: {exc}")

    return {"detail": "Sync complete", "last_synced_at": broker.last_synced_at}


@router.get("/brokers", response_model=list[BrokerOut])
async def list_brokers(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """List all brokers the current user has linked."""
    result = await db.execute(
        select(LinkedBroker).where(LinkedBroker.user_id == current_user.id)
    )
    return result.scalars().all()


@router.delete("/brokers/{broker_id}")
async def unlink_broker(
    broker_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Unlink a broker. Removes the encrypted token — Zenith can no longer access that account."""
    result = await db.execute(
        select(LinkedBroker).where(
            LinkedBroker.id == broker_id,
            LinkedBroker.user_id == current_user.id,
        )
    )
    broker = result.scalar_one_or_none()
    if not broker:
        raise HTTPException(status_code=404, detail="Broker not found")
    await db.delete(broker)
    await db.commit()
    return {"detail": f"Unlinked {broker.institution_name}"}


# ─── Internal ─────────────────────────────────────────────────────────────────

async def _sync_holdings(broker: LinkedBroker, db: AsyncSession):
    """Fetch holdings from Plaid and upsert into positions table for this user."""
    holdings = fetch_holdings(broker.access_token_enc)

    for h in holdings:
        existing = await db.execute(
            select(Position).where(
                Position.user_id == broker.user_id,
                Position.ticker == h["ticker"],
            )
        )
        pos = existing.scalar_one_or_none()
        if pos:
            pos.shares = h["shares"]
            pos.company = h["company"]
            pos.value_usd = h.get("value_usd")
            pos.avg_cost = h.get("avg_cost")
            pos.linked_broker_id = broker.id
        else:
            db.add(Position(
                user_id=broker.user_id,
                linked_broker_id=broker.id,
                ticker=h["ticker"],
                company=h["company"],
                shares=h["shares"],
                value_usd=h.get("value_usd"),
                avg_cost=h.get("avg_cost"),
            ))

    broker.last_synced_at = datetime.now(timezone.utc)
