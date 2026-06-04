# backend/routers/news.py
from datetime import datetime, timezone
from fastapi import APIRouter, Depends
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import NewsItem
from schemas.news import NewsItemOut

router = APIRouter(tags=["news"])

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


@router.get("/news", response_model=list[NewsItemOut])
async def get_news(db: AsyncSession = Depends(get_db), limit: int = 10):
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(limit)
    )
    items = result.scalars().all()
    return [
        NewsItemOut(
            id=item.id,
            ticker=item.ticker,
            headline=item.headline,
            source=item.source,
            impact=item.impact,
            macro_vector=item.macro_vector,
            ago=_ago(item.fetched_at),
            affected_tickers=AFFECTED_MAP.get(item.macro_vector, []),
        )
        for item in items
    ]
