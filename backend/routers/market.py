# backend/routers/market.py
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, Request
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from limiter import limiter
from models import Position, NewsItem
from schemas.market import (
    MetricOut, PriceOut, SectorOut,
    MarketRegimeOut, MacroContextOut, ExecutionWindowOut,
    CrossAssetOut, SectorMomentumOut, ChartOut, ChartPoint,
)
import asyncio
from functools import lru_cache
import yfinance as yf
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
async def get_prices(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(Position).where(Position.user_id == current_user.id))
    tickers = [p.ticker for p in result.scalars().all()]
    quotes = await get_batch_quotes(tickers)
    return [
        PriceOut(ticker=t, price=q["price"], day_change_pct=q["day_change_pct"])
        for t, q in quotes.items()
    ]


@router.get("/market/metrics", response_model=list[MetricOut])
async def get_metrics(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(Position).where(Position.user_id == current_user.id))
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
    ]


@router.get("/market/sectors", response_model=list[SectorOut])
async def get_sectors(db: AsyncSession = Depends(get_db), current_user=Depends(get_current_user)):
    result = await db.execute(select(Position).where(Position.user_id == current_user.id))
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


# ── Cross-asset universe ──────────────────────────────────────────────────────

CROSS_ASSETS = [
    ("SPY",     "S&P 500",      "equity"),
    ("QQQ",     "Nasdaq 100",   "equity"),
    ("IWM",     "Russell 2000", "equity"),
    ("TLT",     "20Y Treasuries","bond"),
    ("GLD",     "Gold",         "commodity"),
    ("^VIX",    "VIX",          "volatility"),
    ("BTC-USD", "Bitcoin",      "crypto"),
    ("DX-Y.NYB","Dollar Index",  "fx"),
]

def _cross_asset_signal(cat: str, day_pct: float) -> str:
    if cat == "volatility":
        return "risk-off" if day_pct > 3 else "risk-on" if day_pct < -3 else "neutral"
    if cat in ("bond", "fx"):
        return "risk-off" if day_pct > 0.4 else "risk-on" if day_pct < -0.4 else "neutral"
    return "risk-on" if day_pct > 0.3 else "risk-off" if day_pct < -0.3 else "neutral"


def _fetch_cross_asset_sync(ticker: str, label: str, category: str) -> CrossAssetOut:
    try:
        hist = yf.Ticker(ticker).history(period="1mo")
        if len(hist) < 6:
            raise ValueError("insufficient history")
        price      = float(hist["Close"].iloc[-1])
        prev_day   = float(hist["Close"].iloc[-2])
        prev_week  = float(hist["Close"].iloc[-6])
        day_pct    = (price - prev_day)  / prev_day  * 100
        week_pct   = (price - prev_week) / prev_week * 100
        signal     = _cross_asset_signal(category, day_pct)
        return CrossAssetOut(ticker=ticker, label=label, category=category,
                             price=price, day_change_pct=round(day_pct, 2),
                             week_change_pct=round(week_pct, 2), signal=signal)
    except Exception:
        return CrossAssetOut(ticker=ticker, label=label, category=category,
                             price=0.0, day_change_pct=0.0, week_change_pct=0.0, signal="neutral")


@router.get("/market/cross-assets", response_model=list[CrossAssetOut])
@limiter.limit("30/minute")
async def get_cross_assets(request: Request):
    loop = asyncio.get_event_loop()
    tasks = [
        loop.run_in_executor(None, _fetch_cross_asset_sync, ticker, label, cat)
        for ticker, label, cat in CROSS_ASSETS
    ]
    return await asyncio.gather(*tasks)


# ── Sector momentum ───────────────────────────────────────────────────────────

SECTOR_ETFS = [
    ("XLK",  "Technology"),
    ("XLF",  "Financials"),
    ("XLE",  "Energy"),
    ("XLV",  "Healthcare"),
    ("XLY",  "Cons. Disc."),
    ("XLP",  "Cons. Staples"),
    ("XLI",  "Industrials"),
    ("XLU",  "Utilities"),
    ("XLRE", "Real Estate"),
    ("XLB",  "Materials"),
    ("XLC",  "Comm. Svcs"),
]

SECTOR_ETF_COLORS = {
    "Technology":    "#4a9eff",
    "Financials":    "#f59e0b",
    "Energy":        "#f97316",
    "Healthcare":    "#a78bfa",
    "Cons. Disc.":   "#00d4aa",
    "Cons. Staples": "#6ee7b7",
    "Industrials":   "#60a5fa",
    "Utilities":     "#fbbf24",
    "Real Estate":   "#f472b6",
    "Materials":     "#34d399",
    "Comm. Svcs":    "#818cf8",
}


def _momentum_signal(pct: float) -> str:
    if pct >  3.0: return "strong"
    if pct >  0.5: return "positive"
    if pct < -3.0: return "weak"
    if pct < -0.5: return "negative"
    return "neutral"


def _fetch_sector_momentum_sync(etf: str, sector: str) -> SectorMomentumOut:
    try:
        hist = yf.Ticker(etf).history(period="2mo")
        if len(hist) < 22:
            raise ValueError("insufficient history")
        price   = float(hist["Close"].iloc[-1])
        p5      = float(hist["Close"].iloc[-6])
        p20     = float(hist["Close"].iloc[-21])
        mom5    = (price - p5)  / p5  * 100
        mom20   = (price - p20) / p20 * 100
        signal  = _momentum_signal(mom5)
        return SectorMomentumOut(sector=sector, etf=etf,
                                 momentum_5d=round(mom5, 2),
                                 momentum_20d=round(mom20, 2),
                                 signal=signal,
                                 color=SECTOR_ETF_COLORS.get(sector, "#6366f1"))
    except Exception:
        return SectorMomentumOut(sector=sector, etf=etf,
                                 momentum_5d=0.0, momentum_20d=0.0,
                                 signal="neutral",
                                 color=SECTOR_ETF_COLORS.get(sector, "#6366f1"))


@router.get("/market/sector-momentum", response_model=list[SectorMomentumOut])
@limiter.limit("30/minute")
async def get_sector_momentum(request: Request):
    loop = asyncio.get_event_loop()
    tasks = [
        loop.run_in_executor(None, _fetch_sector_momentum_sync, etf, sector)
        for etf, sector in SECTOR_ETFS
    ]
    results = await asyncio.gather(*tasks)
    return sorted(results, key=lambda x: -x.momentum_5d)


# ── Chart history ─────────────────────────────────────────────────────────────

PERIOD_MAP = {
    "1d":  ("1d",  "5m"),
    "5d":  ("5d",  "15m"),
    "1mo": ("1mo", "1h"),
    "3mo": ("3mo", "1d"),
    "1y":  ("1y",  "1d"),
}

ASSET_LABELS = {t: l for t, l, _ in CROSS_ASSETS}


def _fetch_chart_sync(ticker: str, period: str, interval: str) -> list[ChartPoint]:
    hist = yf.Ticker(ticker).history(period=period, interval=interval)
    points = []
    for ts, row in hist.iterrows():
        points.append(ChartPoint(
            t=ts.isoformat(),
            o=round(float(row["Open"]),  4),
            h=round(float(row["High"]),  4),
            l=round(float(row["Low"]),   4),
            c=round(float(row["Close"]), 4),
            v=int(row["Volume"]),
        ))
    return points


@router.get("/market/chart/{ticker}", response_model=ChartOut)
@limiter.limit("60/minute")
async def get_chart(request: Request, ticker: str, period: str = "1mo"):
    safe_period = period if period in PERIOD_MAP else "1mo"
    yf_period, yf_interval = PERIOD_MAP[safe_period]
    loop = asyncio.get_event_loop()
    points = await loop.run_in_executor(None, _fetch_chart_sync, ticker, yf_period, yf_interval)
    label = ASSET_LABELS.get(ticker, ticker)
    return ChartOut(ticker=ticker, label=label, period=safe_period, points=points)

# ─── Symbol search (Yahoo autocomplete, keyless) ─────────────────────────────

import httpx as _httpx
from pydantic import BaseModel as _BaseModel


class SymbolResult(_BaseModel):
    symbol: str
    name: str
    exchange: str = ""
    type: str = ""


@router.get("/market/search", response_model=list[SymbolResult])
@limiter.limit("30/minute")
async def search_symbols(request: Request, q: str):
    """Search stocks/ETFs by ticker or company name."""
    q = q.strip()
    if len(q) < 1:
        return []
    try:
        async with _httpx.AsyncClient(timeout=6.0) as client:
            resp = await client.get(
                "https://query2.finance.yahoo.com/v1/finance/search",
                params={"q": q, "quotesCount": 12, "newsCount": 0},
                headers={"User-Agent": "Mozilla/5.0"},
            )
        data = resp.json()
    except Exception:
        return []

    out = []
    for item in data.get("quotes", []):
        if item.get("quoteType") not in ("EQUITY", "ETF"):
            continue
        out.append(SymbolResult(
            symbol=item.get("symbol", ""),
            name=item.get("shortname") or item.get("longname") or "",
            exchange=item.get("exchDisp", ""),
            type=item.get("quoteType", ""),
        ))
        if len(out) >= 8:
            break
    return out


# ─── Trending / most-active stocks ────────────────────────────────────────────

class TrendingStock(_BaseModel):
    symbol: str
    name: str
    price: float
    change_pct: float
    spark: list[float] = []


@router.get("/market/trending", response_model=list[TrendingStock])
@limiter.limit("30/minute")
async def trending_stocks(request: Request, count: int = 6):
    """Most-active US stocks with a mini sparkline for each."""
    try:
        async with _httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(
                "https://query1.finance.yahoo.com/v1/finance/screener/predefined/saved",
                params={"scrIds": "most_actives", "count": max(count, 6)},
                headers={"User-Agent": "Mozilla/5.0"},
            )
        quotes = resp.json()["finance"]["result"][0]["quotes"]
    except Exception:
        return []

    picks = quotes[:count]
    loop = asyncio.get_event_loop()

    async def _spark(sym: str) -> list[float]:
        try:
            pts = await loop.run_in_executor(None, _fetch_chart_sync, sym, "5d", "15m")
            return [round(p.c, 2) for p in pts][-40:]
        except Exception:
            return []

    sparks = await asyncio.gather(*[_spark(q.get("symbol", "")) for q in picks])

    out = []
    for q, spark in zip(picks, sparks):
        out.append(TrendingStock(
            symbol=q.get("symbol", ""),
            name=q.get("shortName") or q.get("longName") or q.get("symbol", ""),
            price=round(q.get("regularMarketPrice", 0) or 0, 2),
            change_pct=round(q.get("regularMarketChangePercent", 0) or 0, 2),
            spark=spark,
        ))
    return out
