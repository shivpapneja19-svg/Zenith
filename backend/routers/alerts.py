# backend/routers/alerts.py
import json
from datetime import datetime, timezone, timedelta
from fastapi import APIRouter, Depends
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import NewsItem, Position
from schemas.alerts import AlertOut, AlertCount

router = APIRouter(tags=["alerts"])

AFFECTED_MAP = {
    "hawkish":  ["AAPL", "AMZN", "GOOGL", "META"],
    "dovish":   ["NVDA", "MSFT", "TSLA"],
    "risk-on":  ["NVDA", "MSFT", "AMZN"],
    "risk-off": ["TSLA", "META"],
    "neutral":  [],
}


def _ago(dt: datetime) -> str:
    diff = datetime.now(timezone.utc) - (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc))
    minutes = int(diff.total_seconds() / 60)
    if minutes < 60:
        return f"{minutes} min ago"
    hours = minutes // 60
    return f"{hours} hr ago"


def _parse_affected_tickers(item: NewsItem) -> list[str]:
    raw = getattr(item, "affected_tickers", "") or ""
    if not raw:
        return AFFECTED_MAP.get(item.macro_vector, [])
    try:
        parsed = json.loads(raw)
        if isinstance(parsed, list):
            return [str(t).strip() for t in parsed if t]
    except (json.JSONDecodeError, ValueError):
        pass
    return [t.strip() for t in raw.split(",") if t.strip()]


@router.get("/alerts", response_model=list[AlertOut])
async def get_alerts(db: AsyncSession = Depends(get_db)):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=48)

    # Fetch recent news
    news_result = await db.execute(
        select(NewsItem)
        .where(NewsItem.fetched_at >= cutoff)
        .order_by(desc(NewsItem.fetched_at))
    )
    all_news = news_result.scalars().all()

    # Fetch held tickers
    pos_result = await db.execute(select(Position))
    held_tickers = {p.ticker for p in pos_result.scalars().all()}

    # Filter: high impact OR ticker matches a held position
    filtered = [
        item for item in all_news
        if item.impact == "high" or item.ticker in held_tickers
    ]

    # Sort: high impact first, then by recency
    filtered.sort(key=lambda x: (0 if x.impact == "high" else 1, -(x.fetched_at.timestamp() if x.fetched_at.tzinfo else x.fetched_at.replace(tzinfo=timezone.utc).timestamp())))

    # Deduplicate by headline
    seen_headlines: set[str] = set()
    deduped = []
    for item in filtered:
        if item.headline not in seen_headlines:
            seen_headlines.add(item.headline)
            deduped.append(item)

    # Limit to 15
    deduped = deduped[:15]

    alerts = []
    for item in deduped:
        alerts.append(AlertOut(
            id=item.id,
            ticker=item.ticker,
            headline=item.headline,
            source=item.source,
            url=item.url or "",
            impact=item.impact,
            macro_vector=item.macro_vector,
            ago=_ago(item.fetched_at),
            is_holding=item.ticker in held_tickers,
            affected_tickers=_parse_affected_tickers(item),
        ))

    return alerts


@router.get("/alerts/count", response_model=AlertCount)
async def get_alerts_count(db: AsyncSession = Depends(get_db)):
    cutoff = datetime.now(timezone.utc) - timedelta(hours=24)

    news_result = await db.execute(
        select(NewsItem)
        .where(NewsItem.fetched_at >= cutoff, NewsItem.impact == "high")
    )
    all_high = news_result.scalars().all()

    pos_result = await db.execute(select(Position))
    held_tickers = {p.ticker for p in pos_result.scalars().all()}

    count = sum(1 for item in all_high if item.ticker in held_tickers)
    return AlertCount(count=count)
