# backend/routers/market.py
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position, NewsItem
from schemas.market import (
    MetricOut, PriceOut, SectorOut,
    MarketRegimeOut, MacroContextOut, ExecutionWindowOut,
)
from services.alpha_vantage import get_batch_quotes

router = APIRouter(tags=["market"])

# Sector classification by ticker
TICKER_SECTOR: dict[str, str] = {
    "NVDA": "Technology", "MSFT": "Technology", "GOOGL": "Technology",
    "META": "Technology", "AMZN": "Consumer",   "AAPL": "Technology",
    "TSLA": "Automotive", "AMD":  "Technology",  "NFLX": "Consumer",
    "SPACEX": "Aerospace",
}

SECTOR_COLORS: dict[str, str] = {
    "Technology": "#4a9eff",
    "Consumer":   "#00d4aa",
    "Automotive": "#f59e0b",
    "Aerospace":  "#e2e8f0",
    "Healthcare": "#a78bfa",
    "Energy":     "#f97316",
    "Other":      "#6366f1",
}

# Macro vector → regime mapping
VECTOR_TO_SENTIMENT: dict[str, str] = {
    "risk-on": "risk-on", "risk-off": "risk-off",
    "hawkish": "risk-off", "dovish": "risk-on", "neutral": "neutral",
}


def _now_et() -> str:
    """Return a simple HH:MM ET string."""
    now = datetime.now(timezone.utc)
    # UTC-4 (EDT) approximation
    hour = (now.hour - 4) % 24
    return f"{hour:02d}:{now.minute:02d} ET"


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
                  change=f"${day_gain:+,.0f} today",       direction=direction(day_gain)),
        MetricOut(label="Day Return",     value=f"${day_gain:+,.0f}",
                  change=f"{day_pct:+.2f}% vs yesterday",  direction=direction(day_gain)),
        MetricOut(label="Cash Available", value="$12,400",
                  change="across all accounts",             direction="neutral"),
    ]


@router.get("/market/sectors", response_model=list[SectorOut])
async def get_sectors(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)

    total = sum(p.shares * quotes.get(p.ticker, {}).get("price", 0.0) for p in positions)

    sector_values: dict[str, float] = {}
    for p in positions:
        price = quotes.get(p.ticker, {}).get("price", 0.0)
        value = p.shares * price
        sector = TICKER_SECTOR.get(p.ticker, "Other")
        sector_values[sector] = sector_values.get(sector, 0.0) + value

    return [
        SectorOut(
            name=sector,
            percentage=round((value / total * 100), 1) if total else 0.0,
            color=SECTOR_COLORS.get(sector, SECTOR_COLORS["Other"]),
        )
        for sector, value in sorted(sector_values.items(), key=lambda x: -x[1])
    ]


@router.get("/market/regime", response_model=MarketRegimeOut)
async def get_regime(db: AsyncSession = Depends(get_db)):
    """Derive market regime from recent news macro vectors."""
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(20)
    )
    items = result.scalars().all()

    # Tally macro vectors from recent news
    vector_counts: dict[str, int] = {}
    for item in items:
        if item.macro_vector:
            vector_counts[item.macro_vector] = vector_counts.get(item.macro_vector, 0) + 1

    dominant = max(vector_counts, key=lambda k: vector_counts[k]) if vector_counts else "neutral"
    sentiment = VECTOR_TO_SENTIMENT.get(dominant, "neutral")

    # High-impact news → high volatility
    high_count = sum(1 for i in items if i.impact == "high")
    volatility = "high" if high_count >= 2 else "moderate" if high_count == 1 else "low"

    if sentiment == "risk-on":
        active = ["Momentum", "Breakout", "Earnings Drift"]
        suppressed = ["Mean Reversion", "Pairs Trading"]
        trend = "trending"
    elif sentiment == "risk-off":
        active = ["Mean Reversion", "Defensive Rotation"]
        suppressed = ["Momentum", "Breakout"]
        trend = "mean-reverting"
    else:
        active = ["Range Trading"]
        suppressed = ["Momentum"]
        trend = "choppy"

    return MarketRegimeOut(
        trend=trend,
        volatility=volatility,
        sentiment=sentiment,
        active_strategies=active,
        suppressed_strategies=suppressed,
        detected_at=_now_et(),
    )


@router.get("/market/macro", response_model=MacroContextOut)
async def get_macro(db: AsyncSession = Depends(get_db)):
    """Synthesise macro context from recent high-impact news."""
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(10)
    )
    items = result.scalars().all()

    high_impact = [i for i in items if i.impact == "high"]
    sources = list({i.source for i in high_impact[:3]}) or ["Market Data"]

    # Dominant vector
    vector_counts: dict[str, int] = {}
    for item in items:
        if item.macro_vector:
            vector_counts[item.macro_vector] = vector_counts.get(item.macro_vector, 0) + 1
    dominant = max(vector_counts, key=lambda k: vector_counts[k]) if vector_counts else "neutral"

    summary = high_impact[0].headline if high_impact else "No significant macro events in current window."

    impact_map = {
        "risk-on":  "Portfolio tech allocation is aligned with current risk-on momentum.",
        "risk-off": "Defensive rotation advised — reduce high-beta positions.",
        "hawkish":  "Rate-sensitive growth names face headwinds. Monitor duration exposure.",
        "dovish":   "Rate cut expectations support growth and tech overweights.",
        "neutral":  "No strong macro directional signal. Focus on earnings catalysts.",
    }

    return MacroContextOut(
        summary=summary,
        dominant_vector=dominant,
        sources=sources,
        injected_at=_now_et(),
        portfolio_impact=impact_map.get(dominant, "Monitor positions closely."),
    )


@router.get("/market/execution-window", response_model=ExecutionWindowOut)
async def get_execution_window():
    """Return static execution window guidance (future: intraday volume model)."""
    now = datetime.now(timezone.utc)
    hour_et = (now.hour - 4) % 24
    minute = now.minute

    # Simple time-of-day liquidity heuristic
    if 9 <= hour_et < 10:
        window, score, slip = "09:30–10:00 ET", 75, "~0.06%"
        advice = "Opening volatility — use limit orders. Avoid market orders first 10 min."
    elif 14 <= hour_et < 15:
        window, score, slip = "14:45–15:15 ET", 82, "~0.04%"
        advice = "Institutional rebalancing window — tightest spreads of the session."
    elif 15 <= hour_et < 16:
        window, score, slip = "15:30–16:00 ET", 78, "~0.05%"
        advice = "MOC liquidity building. Good for larger orders routing via Fidelity."
    else:
        window, score, slip = "14:45–15:15 ET", 65, "~0.08%"
        advice = "Off-peak session — use limit orders and expect wider spreads."

    return ExecutionWindowOut(
        recommended=window,
        liquidity_score=score,
        projected_slippage=slip,
        venue_advice=advice,
    )
