# backend/scheduler.py
from sqlalchemy import select
# NOTE: Using SQLite dialect for on_conflict_do_nothing. In production with
# PostgreSQL, swap for: from sqlalchemy.dialects.postgresql import insert as pg_insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from config import settings
from database import AsyncSessionLocal
from models import NewsItem, Position
from services.finnhub import fetch_news

scheduler = AsyncIOScheduler()


async def refresh_news():
    """Fetch news for all tracked tickers. Skips duplicates via unique constraint."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Position))
        tickers = [p.ticker for p in result.scalars().all()]

        for ticker in tickers:
            articles = await fetch_news(ticker)
            for article in articles:
                stmt = sqlite_insert(NewsItem).values(
                    ticker=article["ticker"],
                    headline=article["headline"],
                    source=article["source"],
                    impact=article["impact"],
                    macro_vector=article["macro_vector"],
                    url=article["url"],
                ).on_conflict_do_nothing(index_elements=["ticker", "url"])
                await db.execute(stmt)
        await db.commit()


def start_scheduler():
    scheduler.add_job(
        refresh_news,
        "interval",
        minutes=settings.news_refresh_minutes,
        id="news_refresh",
        replace_existing=True,
    )
    scheduler.start()
