# backend/routers/portfolio.py
import asyncio
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from models import Position, Broker, LinkedBroker, User
from schemas import PositionOut, BrokerOut
from services.alpha_vantage import get_batch_quotes
from services.signals import get_batch_signals

router = APIRouter(tags=["portfolio"])


@router.get("/portfolio/positions", response_model=list[PositionOut])
async def list_positions(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(Position).where(Position.user_id == current_user.id)
    )
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]

    quotes, signals = await asyncio.gather(
        get_batch_quotes(tickers),
        get_batch_signals(tickers),
    )

    total = sum(p.shares * quotes.get(p.ticker, {}).get("price", 0.0) for p in positions)

    out = []
    for pos in positions:
        price = quotes.get(pos.ticker, {}).get("price", 0.0)
        value = pos.shares * price
        allocation = (value / total * 100) if total else 0.0
        sig = signals.get(pos.ticker, {})
        out.append(PositionOut(
            ticker=pos.ticker,
            company=pos.company,
            shares=pos.shares,
            value=f"${value:,.0f}",
            allocation=round(allocation, 1),
            day_change=quotes.get(pos.ticker, {}).get("day_change_pct", 0.0),
            color=pos.color,
            signal=sig.get("signal", "hold"),
            signalStrength=sig.get("signalStrength", 50),
            signalNarrative=sig.get("signalNarrative", ""),
            signalFactors=sig.get("signalFactors", []),
            confidenceInterval=sig.get("confidenceInterval", [0.0, 0.0]),
            crowdScore=sig.get("crowdScore", 50),
            crowdLabel=sig.get("crowdLabel", "moderate"),
        ))
    return out


@router.get("/portfolio/brokers", response_model=list[BrokerOut])
async def list_brokers(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(LinkedBroker).where(LinkedBroker.user_id == current_user.id)
    )
    brokers = result.scalars().all()
    return [
        BrokerOut(
            name=b.institution_name,
            accounts_label="linked",
            value="—",
        )
        for b in brokers
    ]


# ─── Portfolio value trend (sum of holdings over time) ────────────────────────

from typing import Optional as _Optional
from pydantic import BaseModel as _BaseModel
from routers.market import _fetch_chart_sync, PERIOD_MAP
import asyncio as _asyncio


class TrendPoint(_BaseModel):
    t: str
    v: float


class TrendOut(_BaseModel):
    period: str
    points: list[TrendPoint]
    start_value: float
    end_value: float
    change: float
    change_pct: float


@router.get("/portfolio/trend", response_model=TrendOut)
async def portfolio_trend(
    period: str = "1mo",
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Real portfolio value over time: sum of each holding's close x shares."""
    safe_period = period if period in PERIOD_MAP else "1mo"
    yf_period, yf_interval = PERIOD_MAP[safe_period]

    result = await db.execute(select(Position).where(Position.user_id == current_user.id))
    positions = result.scalars().all()
    if not positions:
        return TrendOut(period=safe_period, points=[], start_value=0, end_value=0, change=0, change_pct=0)

    loop = _asyncio.get_event_loop()
    series: dict[str, float] = {}
    for p in positions:
        try:
            pts = await loop.run_in_executor(None, _fetch_chart_sync, p.ticker, yf_period, yf_interval)
        except Exception:
            continue
        shares = p.shares or 0
        for pt in pts:
            # pt may be a pydantic ChartPoint with .t and .c
            t = getattr(pt, "t", None)
            c = getattr(pt, "c", None)
            if t is None or c is None:
                continue
            series[t] = series.get(t, 0.0) + c * shares

    ordered = sorted(series.items())
    points = [TrendPoint(t=t, v=round(v, 2)) for t, v in ordered]
    start = points[0].v if points else 0.0
    end = points[-1].v if points else 0.0
    return TrendOut(
        period=safe_period,
        points=points,
        start_value=start,
        end_value=end,
        change=round(end - start, 2),
        change_pct=round((end - start) / start * 100, 2) if start else 0.0,
    )
