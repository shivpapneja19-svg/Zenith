# backend/routers/market.py
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position
from schemas.market import MetricOut, PriceOut
from services.alpha_vantage import get_batch_quotes

router = APIRouter(tags=["market"])


@router.get("/market/prices", response_model=list[PriceOut])
async def get_prices(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    tickers = [p.ticker for p in result.scalars().all()]
    quotes = await get_batch_quotes(tickers)
    return [
        PriceOut(ticker=t, price=q["price"], day_change_pct=q["day_change_pct"])
        for t, q in quotes.items()
    ]


@router.get("/market/metrics", response_model=list[MetricOut])
async def get_metrics(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)

    total = sum(p.shares * quotes.get(p.ticker, {}).get("price", 0.0) for p in positions)
    day_gain = sum(
        p.shares * quotes.get(p.ticker, {}).get("price", 0.0)
        * quotes.get(p.ticker, {}).get("day_change_pct", 0.0) / 100
        for p in positions
    )
    day_pct = (day_gain / (total - day_gain) * 100) if (total - day_gain) else 0.0

    def direction(v: float) -> str:
        return "up" if v > 0 else "down" if v < 0 else "neutral"

    return [
        MetricOut(label="Total Value",    value=f"${total:,.0f}",
                  change=f"+${day_gain:,.0f} today",        direction=direction(day_gain)),
        MetricOut(label="Day Return",     value=f"${day_gain:+,.0f}",
                  change=f"{day_pct:+.2f}% vs yesterday",  direction=direction(day_gain)),
        MetricOut(label="Cash Available", value="$12,400",  # TODO: pull from broker accounts
                  change="across all accounts",             direction="neutral"),
    ]
