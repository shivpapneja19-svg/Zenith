# backend/scheduler.py
from sqlalchemy import select, insert
from sqlalchemy.dialects.sqlite import insert as sqlite_insert
from apscheduler.schedulers.asyncio import AsyncIOScheduler
from config import settings
from database import AsyncSessionLocal
from models import NewsItem, Position, WatchlistItem
from services.finnhub import fetch_news

scheduler = AsyncIOScheduler()


def _make_insert_stmt(article: dict):
    """Build an upsert statement that works for both SQLite and PostgreSQL."""
    db_url = settings.database_url
    if "postgresql" in db_url:
        from sqlalchemy.dialects.postgresql import insert as pg_insert
        return pg_insert(NewsItem).values(
            ticker=article["ticker"],
            headline=article["headline"],
            source=article["source"],
            impact=article["impact"],
            macro_vector=article["macro_vector"],
            url=article["url"],
            affected_tickers=",".join(article.get("affected_tickers", [])),
        ).on_conflict_do_nothing(index_elements=["ticker", "url"])
    else:
        return sqlite_insert(NewsItem).values(
            ticker=article["ticker"],
            headline=article["headline"],
            source=article["source"],
            impact=article["impact"],
            macro_vector=article["macro_vector"],
            url=article["url"],
            affected_tickers=",".join(article.get("affected_tickers", [])),
        ).on_conflict_do_nothing(index_elements=["ticker", "url"])


async def refresh_news():
    """Fetch news, then evaluate alert rules and seed organic news alerts."""
    async with AsyncSessionLocal() as db:
        pos = await db.execute(select(Position.ticker).distinct())
        wl = await db.execute(select(WatchlistItem.ticker).distinct())
        tickers = sorted({t for (t,) in pos.all()} | {t for (t,) in wl.all()})

        for ticker in tickers:
            articles = await fetch_news(ticker)
            for article in articles:
                stmt = _make_insert_stmt(article)
                await db.execute(stmt)
        await db.commit()

    # Evaluate user-defined rules and fire organic news alerts
    from services.alerts import evaluate_rules, seed_news_alerts
    async with AsyncSessionLocal() as db:
        await evaluate_rules(db)
        await seed_news_alerts(db)


def start_scheduler():
    scheduler.add_job(
        refresh_news,
        "interval",
        minutes=settings.news_refresh_minutes,
        id="news_refresh",
        replace_existing=True,
    )
    # Daily portfolio snapshot at 4:30 PM ET (20:30 UTC)
    from services.history import record_today_snapshot
    scheduler.add_job(
        record_today_snapshot,
        "cron",
        hour=20,
        minute=30,
        id="daily_snapshot",
        replace_existing=True,
    )
    scheduler.start()
