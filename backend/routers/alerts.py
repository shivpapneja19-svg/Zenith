# backend/routers/alerts.py
from __future__ import annotations

from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, desc, update
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from limiter import limiter
from models import AlertRule, TriggeredAlert, User
from routers.watchlist import is_valid_ticker

router = APIRouter(prefix="/alerts", tags=["alerts"])


# ─── Schemas ──────────────────────────────────────────────────────────────────

class RuleCreate(BaseModel):
    ticker: str
    rule_type: str      # price_above | price_below | signal_change | high_news
    threshold: Optional[float] = None


class RuleOut(BaseModel):
    id: int
    ticker: str
    rule_type: str
    threshold: Optional[float]
    active: bool
    created_at: datetime
    model_config = {"from_attributes": True}


class TriggeredAlertOut(BaseModel):
    id: int
    ticker: str
    title: str
    message: str
    severity: str
    read: bool
    triggered_at: datetime
    model_config = {"from_attributes": True}


class UnreadCount(BaseModel):
    count: int


# ─── Rules CRUD ───────────────────────────────────────────────────────────────

@router.get("/rules", response_model=list[RuleOut])
async def list_rules(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertRule).where(AlertRule.user_id == current_user.id)
        .order_by(desc(AlertRule.created_at))
    )
    return result.scalars().all()


_FREE_RULE_LIMIT = 3


@router.post("/rules", response_model=RuleOut, status_code=201)
async def create_rule(
    payload: RuleCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    if payload.rule_type not in ("price_above", "price_below", "signal_change", "high_news"):
        raise HTTPException(status_code=400, detail="Invalid rule_type")
    if not is_valid_ticker(payload.ticker.strip().upper()):
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    # Free tier: up to 3 rules; Operator/Quant unlimited
    if current_user.subscription_tier not in ("operator", "quant"):
        count_result = await db.execute(
            select(AlertRule).where(AlertRule.user_id == current_user.id)
        )
        if len(count_result.scalars().all()) >= _FREE_RULE_LIMIT:
            raise HTTPException(
                status_code=403,
                detail=f"Free plan includes {_FREE_RULE_LIMIT} alert rules. Upgrade to Operator for unlimited alerts.",
            )
    if payload.rule_type in ("price_above", "price_below"):
        if payload.threshold is None or payload.threshold <= 0:
            raise HTTPException(status_code=400, detail="threshold must be a positive price for price rules")

    rule = AlertRule(
        user_id=current_user.id,
        ticker=payload.ticker.upper(),
        rule_type=payload.rule_type,
        threshold=payload.threshold,
    )
    db.add(rule)
    await db.commit()
    await db.refresh(rule)

    # Evaluate immediately: if the condition already holds (e.g. price is
    # already past the threshold), the alert fires now, not at the next
    # scheduler pass.
    try:
        from services.alerts import evaluate_single_rule
        await evaluate_single_rule(rule, db)
    except Exception:
        pass  # instant check is best-effort; the scheduler will catch up

    return rule


@router.delete("/rules/{rule_id}", status_code=204)
async def delete_rule(
    rule_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertRule).where(AlertRule.id == rule_id, AlertRule.user_id == current_user.id)
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    await db.delete(rule)
    await db.commit()


@router.patch("/rules/{rule_id}/toggle", response_model=RuleOut)
async def toggle_rule(
    rule_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(AlertRule).where(AlertRule.id == rule_id, AlertRule.user_id == current_user.id)
    )
    rule = result.scalar_one_or_none()
    if not rule:
        raise HTTPException(status_code=404, detail="Rule not found")
    rule.active = not rule.active
    await db.commit()
    await db.refresh(rule)
    return rule


# ─── Feed ─────────────────────────────────────────────────────────────────────

@router.get("/feed", response_model=list[TriggeredAlertOut])
async def get_feed(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = 30,
):
    result = await db.execute(
        select(TriggeredAlert).where(TriggeredAlert.user_id == current_user.id)
        .order_by(desc(TriggeredAlert.triggered_at)).limit(limit)
    )
    return result.scalars().all()


@router.get("/unread", response_model=UnreadCount)
async def unread_count(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(TriggeredAlert).where(
            TriggeredAlert.user_id == current_user.id,
            TriggeredAlert.read == False,
        )
    )
    return UnreadCount(count=len(result.scalars().all()))


@router.post("/read-all", status_code=204)
async def mark_all_read(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    await db.execute(
        update(TriggeredAlert)
        .where(TriggeredAlert.user_id == current_user.id, TriggeredAlert.read == False)
        .values(read=True)
    )
    await db.commit()


@router.post("/read/{alert_id}", status_code=204)
async def mark_read(
    alert_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(TriggeredAlert).where(
            TriggeredAlert.id == alert_id, TriggeredAlert.user_id == current_user.id
        )
    )
    alert = result.scalar_one_or_none()
    if not alert:
        raise HTTPException(status_code=404, detail="Alert not found")
    alert.read = True
    await db.commit()
