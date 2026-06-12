# backend/services/alpha_vantage.py
# Data source: Yahoo Finance via yfinance (no API key, no rate limits)
import asyncio
import time
import yfinance as yf

# Private / non-exchange tickers with fixed valuations (no public market data)
_PRIVATE_TICKERS: dict[str, dict] = {
    "SPACEX": {"price": 210.00, "day_change_pct": 0.0},   # ~$210/share latest secondary market
}

# In-memory cache: {ticker: {price, day_change_pct, fetched_at}}
_cache: dict[str, dict] = {}
_CACHE_TTL = 60  # seconds


def _fetch_quote_sync(ticker: str) -> dict:
    """Fetch a single quote synchronously via yfinance.
    Uses history() so it works after hours and on weekends."""
    try:
        df = yf.Ticker(ticker).history(period="2d")
        if df.empty:
            return {"price": 0.0, "day_change_pct": 0.0, "fetched_at": time.time()}
        price = float(df["Close"].iloc[-1])
        prev_close = float(df["Close"].iloc[-2]) if len(df) >= 2 else price
        day_change_pct = ((price - prev_close) / prev_close * 100) if prev_close else 0.0
        return {
            "price": round(price, 2),
            "day_change_pct": round(day_change_pct, 2),
            "fetched_at": time.time(),
        }
    except Exception:
        return {"price": 0.0, "day_change_pct": 0.0, "fetched_at": time.time()}


async def get_quote(ticker: str) -> dict:
    """Return {price, day_change_pct} for a ticker, with 60s cache."""
    # Private companies — return fixed valuation, no exchange lookup
    if ticker in _PRIVATE_TICKERS:
        return {**_PRIVATE_TICKERS[ticker], "fetched_at": time.time(), "private": True}
    cached = _cache.get(ticker)
    if cached and time.time() - cached["fetched_at"] < _CACHE_TTL:
        return cached
    result = await asyncio.to_thread(_fetch_quote_sync, ticker)
    _cache[ticker] = result
    return result


async def get_batch_quotes(tickers: list[str]) -> dict[str, dict]:
    """Fetch quotes for multiple tickers concurrently."""
    results = await asyncio.gather(*[get_quote(t) for t in tickers])
    return dict(zip(tickers, results))


async def get_intraday_prices(ticker: str, interval: str = "5m") -> list[float]:
    """Return list of closing prices for last 30 intraday bars."""
    def _fetch():
        try:
            df = yf.Ticker(ticker).history(period="1d", interval=interval)
            return df["Close"].dropna().tolist()[-30:]
        except Exception:
            return []
    return await asyncio.to_thread(_fetch)
