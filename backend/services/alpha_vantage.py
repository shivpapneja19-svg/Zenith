# backend/services/alpha_vantage.py
import time
import asyncio
import httpx
from config import settings

BASE_URL = "https://www.alphavantage.co/query"

# In-memory cache: {ticker: {price, day_change_pct, fetched_at}}
_cache: dict[str, dict] = {}


async def get_quote(ticker: str) -> dict:
    """Return {price, day_change_pct} for a ticker. Falls back to 0.0 on error."""
    cached = _cache.get(ticker)
    if cached and time.time() - cached["fetched_at"] < 60:
        return cached

    if not settings.alpha_vantage_api_key:
        return {"price": 0.0, "day_change_pct": 0.0}

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(BASE_URL, params={
                "function": "GLOBAL_QUOTE",
                "symbol": ticker,
                "apikey": settings.alpha_vantage_api_key,
            })
            resp.raise_for_status()
            data = resp.json().get("Global Quote", {})
            result = {
                "price": float(data.get("05. price", 0)),
                "day_change_pct": float(data.get("10. change percent", "0%").replace("%", "")),
                "fetched_at": time.time(),
            }
            _cache[ticker] = result
            return result
    except Exception:
        return {"price": 0.0, "day_change_pct": 0.0}


async def get_batch_quotes(tickers: list[str]) -> dict[str, dict]:
    """Fetch quotes for multiple tickers concurrently."""
    results = await asyncio.gather(*[get_quote(t) for t in tickers])
    return dict(zip(tickers, results))


async def get_intraday_prices(ticker: str, interval: str = "5min") -> list[float]:
    """Return list of closing prices for last 30 intraday bars."""
    if not settings.alpha_vantage_api_key:
        return []
    try:
        async with httpx.AsyncClient(timeout=10.0) as client:
            resp = await client.get(BASE_URL, params={
                "function": "TIME_SERIES_INTRADAY",
                "symbol": ticker,
                "interval": interval,
                "outputsize": "compact",
                "apikey": settings.alpha_vantage_api_key,
            })
            resp.raise_for_status()
            data = resp.json()
            series = data.get(f"Time Series ({interval})", {})
            prices = [float(v["4. close"]) for v in list(series.values())[:30]]
            return list(reversed(prices))
    except Exception:
        return []
