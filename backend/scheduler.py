# backend/scheduler.py
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from config import settings
from database import AsyncSessionLocal
from models import NewsItem, Position
from services.finnhub import fetch_news

scheduler = AsyncIOScheduler()


async def refresh_news():
    """Fetch news for all tracked tickers and insert into DB."""
    async with AsyncSessionLocal() as db:
        from sqlalchemy import select
        result = await db.execute(select(Position))
        tickers = [p.ticker for p in result.scalars().all()]

        for ticker in tickers:
            articles = await fetch_news(ticker)
            for article in articles:
                item = NewsItem(
                    ticker=article["ticker"],
                    headline=article["headline"],
                    source=article["source"],
                    impact=article["impact"],
                    macro_vector=article["macro_vector"],
                    url=article["url"],
                )
                db.add(item)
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
