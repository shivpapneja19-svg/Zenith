# backend/routers/portfolio.py
import asyncio
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position, Broker
from schemas import PositionOut, BrokerOut
from services.alpha_vantage import get_batch_quotes
from services.signals import get_batch_signals

router = APIRouter(tags=["portfolio"])


@router.get("/portfolio/positions", response_model=list[PositionOut])
async def list_positions(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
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
async def list_brokers(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Broker))
    brokers = result.scalars().all()
    return [
        BrokerOut(
            name=b.name,
            accounts_label=b.accounts_label,
            value=f"${b.value_usd:,.0f}",
        )
        for b in brokers
    ]
