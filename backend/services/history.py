"""Portfolio history backfill and daily snapshot service."""
from datetime import datetime, timezone, date, timedelta

import yfinance as yf
from sqlalchemy import select
from sqlalchemy.dialects.sqlite import insert as sqlite_insert

from database import AsyncSessionLocal
from models import Position
from models.portfolio_snapshot import PortfolioSnapshot

SPACEX_TICKER = "SPACEX"
SPACEX_FIXED_PRICE = 210.00


def _period_to_yf(period: str) -> str:
    mapping = {"1mo": "1mo", "3mo": "3mo", "6mo": "6mo", "1y": "1y"}
    return mapping.get(period, "3mo")


async def backfill_history(days: int = 90) -> None:
    """Fetch historical closing prices and insert missing PortfolioSnapshot rows."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Position))
        positions = result.scalars().all()

    if not positions:
        return

    real_tickers = [p.ticker for p in positions if p.ticker != SPACEX_TICKER]
    spacex_positions = [p for p in positions if p.ticker == SPACEX_TICKER]

    # Fetch historical closes for real tickers (one yfinance call)
    closes = {}
    if real_tickers:
        df = yf.download(real_tickers, period="3mo", auto_adjust=True, progress=False)["Close"]
        # Normalize: if single ticker, df is a Series; multi-ticker, df is a DataFrame
        if hasattr(df, "columns"):
            closes = df.to_dict()  # {ticker: {date: price}}
        else:
            closes = {real_tickers[0]: df.to_dict()}

    # Determine trading days covered
    trading_days: set[date] = set()
    for ticker_prices in closes.values():
        for ts in ticker_prices.keys():
            d = ts.date() if hasattr(ts, "date") else ts
            trading_days.add(d.isoformat() if hasattr(d, "isoformat") else str(d))

    if not trading_days:
        return

    async with AsyncSessionLocal() as db:
        # Find already-existing snapshot dates
        existing = await db.execute(select(PortfolioSnapshot.date))
        existing_dates = {row[0] for row in existing.all()}

        for day_str in sorted(trading_days):
            if day_str in existing_dates:
                continue

            total_value = 0.0
            for pos in positions:
                if pos.ticker == SPACEX_TICKER:
                    total_value += pos.shares * SPACEX_FIXED_PRICE
                else:
                    ticker_prices = closes.get(pos.ticker, {})
                    price = None
                    for ts, p in ticker_prices.items():
                        d = ts.date() if hasattr(ts, "date") else ts
                        d_str = d.isoformat() if hasattr(d, "isoformat") else str(d)
                        if d_str == day_str:
                            price = p
                            break
                    if price is not None and not (hasattr(price, "__class__") and price.__class__.__name__ == "float" and price != price):
                        total_value += pos.shares * float(price)

            # Compute day_change vs previous snapshot
            prev_days = [d for d in sorted(trading_days) if d < day]
            day_change = 0.0
            day_change_pct = 0.0
            # We'll leave day_change as 0 during backfill for simplicity;
            # it can be recomputed from the series client-side or in a follow-up pass.

            stmt = sqlite_insert(PortfolioSnapshot).values(
                date=day_str,
                total_value=round(total_value, 2),
                day_change=day_change,
                day_change_pct=day_change_pct,
                recorded_at=datetime.now(timezone.utc).isoformat(),
            ).on_conflict_do_nothing(index_elements=["date"])
            await db.execute(stmt)

        # Second pass: compute day_change from inserted rows
        result = await db.execute(
            select(PortfolioSnapshot).order_by(PortfolioSnapshot.date)
        )
        snapshots = result.scalars().all()
        prev_value = None
        for snap in snapshots:
            if prev_value is not None:
                snap.day_change = round(snap.total_value - prev_value, 2)
                snap.day_change_pct = round((snap.day_change / prev_value) * 100, 4) if prev_value else 0.0
            prev_value = snap.total_value

        await db.commit()


async def record_today_snapshot() -> None:
    """Compute today's portfolio value and upsert a PortfolioSnapshot."""
    async with AsyncSessionLocal() as db:
        result = await db.execute(select(Position))
        positions = result.scalars().all()

    if not positions:
        return

    real_tickers = [p.ticker for p in positions if p.ticker != SPACEX_TICKER]
    today = datetime.now(timezone.utc).date().isoformat()

    closes_today: dict[str, float] = {}
    if real_tickers:
        df = yf.download(real_tickers, period="5d", auto_adjust=True, progress=False)["Close"]
        if hasattr(df, "columns"):
            for ticker in real_tickers:
                if ticker in df.columns:
                    series = df[ticker].dropna()
                    if not series.empty:
                        closes_today[ticker] = float(series.iloc[-1])
        else:
            series = df.dropna()
            if not series.empty:
                closes_today[real_tickers[0]] = float(series.iloc[-1])

    total_value = 0.0
    for pos in positions:
        if pos.ticker == SPACEX_TICKER:
            total_value += pos.shares * SPACEX_FIXED_PRICE
        else:
            price = closes_today.get(pos.ticker, 0.0)
            total_value += pos.shares * price

    total_value = round(total_value, 2)

    async with AsyncSessionLocal() as db:
        # Get yesterday's snapshot for day_change
        result = await db.execute(
            select(PortfolioSnapshot)
            .where(PortfolioSnapshot.date < today)
            .order_by(PortfolioSnapshot.date.desc())
            .limit(1)
        )
        prev = result.scalar_one_or_none()
        day_change = round(total_value - prev.total_value, 2) if prev else 0.0
        day_change_pct = round((day_change / prev.total_value) * 100, 4) if prev and prev.total_value else 0.0

        now_str = datetime.now(timezone.utc).isoformat()
        stmt = sqlite_insert(PortfolioSnapshot).values(
            date=today,
            total_value=total_value,
            day_change=day_change,
            day_change_pct=day_change_pct,
            recorded_at=now_str,
        ).on_conflict_do_update(
            index_elements=["date"],
            set_={
                "total_value": total_value,
                "day_change": day_change,
                "day_change_pct": day_change_pct,
                "recorded_at": now_str,
            },
        )
        await db.execute(stmt)
        await db.commit()
