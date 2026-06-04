# Zenith Intelligence Pipeline Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Wire the five Zenith differentiators (XSE, Regime Switcher, Macro Context Injector, Smart Execution Layer, Anti-Convergence Engine) to live data sources and expose them through the FastAPI backend.

**Architecture:** Each feature is a dedicated service module under `backend/services/`. A single `/api/v1/intelligence` router aggregates all five outputs into one response payload the frontend polls every 60 seconds. XSE narratives are generated on-demand by Claude. Regime and Macro are recomputed by the APScheduler every 5 minutes. Crowd scores are fetched from StockTwits REST API. Execution windows are computed from intraday Alpha Vantage data.

**Prerequisites:** Plan A (`2026-06-03-zenith-backend-core.md`) must be complete. Backend must be running with positions seeded and Alpha Vantage / Finnhub / Anthropic keys set.

**Tech Stack:** FastAPI (existing), Anthropic SDK (existing), Alpha Vantage (existing), StockTwits REST API (free, no key needed), httpx, numpy (for regime calculation)

---

## File Structure

```
backend/
├── services/
│   ├── regime.py               # Regime detection from price + VIX data
│   ├── macro_context.py        # Macro vector aggregation from news DB
│   ├── xse.py                  # XSE: Claude-generated signal narratives
│   ├── execution.py            # Execution window + liquidity scoring
│   └── crowd.py                # StockTwits sentiment + crowd scoring
├── routers/
│   └── intelligence.py         # GET /intelligence (aggregated) + POST /intelligence/xse/:ticker
├── schemas/
│   └── intelligence.py         # Pydantic schemas for all five features
└── tests/
    ├── test_regime.py
    ├── test_macro.py
    ├── test_xse.py
    ├── test_execution.py
    ├── test_crowd.py
    └── test_intelligence.py
```

**Frontend changes:**
```
components/
├── TopBar.tsx          — poll /intelligence for regime
├── MacroContextBanner.tsx  — poll /intelligence for macro + execution
└── PositionsTable.tsx  — poll /intelligence/xse/:ticker on row expand
```

---

## Task 1: Intelligence Schemas

**Files:**
- Create: `backend/schemas/intelligence.py`

- [ ] **Step 1: Create backend/schemas/intelligence.py**

```python
# backend/schemas/intelligence.py
from pydantic import BaseModel


class RegimeOut(BaseModel):
    trend: str          # "trending" | "mean-reverting" | "choppy"
    volatility: str     # "low" | "moderate" | "high"
    sentiment: str      # "risk-on" | "risk-off" | "neutral"
    active_strategies: list[str]
    suppressed_strategies: list[str]
    detected_at: str


class MacroContextOut(BaseModel):
    summary: str
    dominant_vector: str    # "hawkish" | "dovish" | "risk-on" | "risk-off" | "neutral"
    sources: list[str]
    injected_at: str
    portfolio_impact: str


class ExecutionWindowOut(BaseModel):
    recommended: str
    liquidity_score: int    # 0–100
    projected_slippage: str
    venue_advice: str


class SignalFactorOut(BaseModel):
    name: str
    fired: bool
    reliability: int


class XSEOut(BaseModel):
    ticker: str
    signal: str             # "buy" | "sell" | "hold" | "watch"
    signal_strength: int    # 0–100
    narrative: str
    factors: list[SignalFactorOut]
    confidence_low: float
    confidence_high: float


class CrowdScoreOut(BaseModel):
    ticker: str
    score: int              # 0–100
    label: str              # "unique" | "moderate" | "crowded" | "saturated"
    bull_count: int
    bear_count: int


class IntelligenceOut(BaseModel):
    regime: RegimeOut
    macro: MacroContextOut
    execution: ExecutionWindowOut
    crowd_scores: list[CrowdScoreOut]
```

- [ ] **Step 2: Run existing tests to confirm nothing broken**

```bash
cd backend && source .venv/bin/activate && pytest tests/ -v
```

Expected: all existing tests `PASSED`

- [ ] **Step 3: Commit**

```bash
git add backend/schemas/intelligence.py
git commit -m "feat(intelligence): add intelligence schemas"
```

---

## Task 2: Regime Detection Service

**Files:**
- Create: `backend/services/regime.py`
- Create: `backend/tests/test_regime.py`

- [ ] **Step 1: Install numpy**

```bash
pip install numpy==1.26.4
echo "numpy==1.26.4" >> requirements.txt
```

- [ ] **Step 2: Write failing test**

Create `backend/tests/test_regime.py`:

```python
# backend/tests/test_regime.py
import pytest
from services.regime import classify_regime, RegimeResult


def test_trending_high_vol():
    # Prices trending up with large swings = trending + high vol
    prices = [100, 102, 105, 109, 114, 120, 127]
    result = classify_regime(prices)
    assert result.trend == "trending"
    assert result.volatility == "high"


def test_mean_reverting_low_vol():
    # Prices oscillating around a mean with small swings
    prices = [100, 101, 99, 100, 101, 100, 99, 100]
    result = classify_regime(prices)
    assert result.trend == "mean-reverting"


def test_returns_correct_strategies():
    prices = [100, 102, 105, 109, 114, 120]
    result = classify_regime(prices)
    assert isinstance(result.active_strategies, list)
    assert isinstance(result.suppressed_strategies, list)
    assert len(result.active_strategies) > 0
```

Run: `pytest tests/test_regime.py -v`
Expected: `FAILED` — `services.regime` not found

- [ ] **Step 3: Implement backend/services/regime.py**

```python
# backend/services/regime.py
from dataclasses import dataclass
from datetime import datetime
import numpy as np


STRATEGY_MAP = {
    ("trending", "high"):      (["Momentum", "Breakout", "Earnings Drift"],   ["Mean Reversion", "Pairs Trading"]),
    ("trending", "moderate"):  (["Momentum", "Trend Following"],               ["Mean Reversion"]),
    ("trending", "low"):       (["Trend Following", "Carry"],                  ["Breakout"]),
    ("mean-reverting", "high"):(["Volatility Selling"],                        ["Momentum", "Breakout"]),
    ("mean-reverting", "moderate"):(["Mean Reversion", "Pairs Trading"],       ["Momentum"]),
    ("mean-reverting", "low"): (["Mean Reversion", "Pairs Trading", "Carry"],  ["Breakout", "Momentum"]),
    ("choppy", "high"):        (["Cash", "Hedging"],                           ["Momentum", "Breakout", "Mean Reversion"]),
    ("choppy", "moderate"):    (["Selective Breakout"],                        ["Momentum", "Mean Reversion"]),
    ("choppy", "low"):         (["Carry", "Pairs Trading"],                    ["Breakout"]),
}


@dataclass
class RegimeResult:
    trend: str
    volatility: str
    sentiment: str
    active_strategies: list[str]
    suppressed_strategies: list[str]
    detected_at: str


def classify_regime(prices: list[float]) -> RegimeResult:
    """
    Classify market regime from a price series.
    - trend: slope of linear regression on prices
    - volatility: annualised daily return std
    - sentiment: direction of recent momentum
    """
    arr = np.array(prices, dtype=float)
    returns = np.diff(arr) / arr[:-1]

    # Trend: use R² of linear fit — high R² = trending, low = mean-reverting/choppy
    x = np.arange(len(arr))
    coeffs = np.polyfit(x, arr, 1)
    fitted = np.polyval(coeffs, x)
    ss_res = np.sum((arr - fitted) ** 2)
    ss_tot = np.sum((arr - arr.mean()) ** 2)
    r2 = 1 - (ss_res / ss_tot) if ss_tot > 0 else 0

    if r2 > 0.85:
        trend = "trending"
    elif r2 > 0.4:
        trend = "choppy"
    else:
        trend = "mean-reverting"

    # Volatility: annualised std of returns
    vol = float(np.std(returns) * np.sqrt(252))
    if vol > 0.35:
        volatility = "high"
    elif vol > 0.15:
        volatility = "moderate"
    else:
        volatility = "low"

    # Sentiment: recent momentum direction
    sentiment = "risk-on" if coeffs[0] > 0 else "risk-off" if coeffs[0] < 0 else "neutral"

    active, suppressed = STRATEGY_MAP.get(
        (trend, volatility),
        (["Selective"], ["None"])
    )

    return RegimeResult(
        trend=trend,
        volatility=volatility,
        sentiment=sentiment,
        active_strategies=active,
        suppressed_strategies=suppressed,
        detected_at=datetime.utcnow().strftime("%H:%M ET"),
    )


async def get_current_regime(tickers: list[str]) -> RegimeResult:
    """
    Fetch intraday prices for SPY (market proxy) and classify regime.
    Falls back to trending/moderate/risk-on if API unavailable.
    """
    from services.alpha_vantage import get_intraday_prices
    prices = await get_intraday_prices("SPY")
    if not prices or len(prices) < 5:
        return RegimeResult(
            trend="trending", volatility="moderate", sentiment="risk-on",
            active_strategies=["Momentum", "Trend Following"],
            suppressed_strategies=["Mean Reversion"],
            detected_at=datetime.utcnow().strftime("%H:%M ET"),
        )
    return classify_regime(prices)
```

- [ ] **Step 4: Add get_intraday_prices to alpha_vantage.py**

Append to `backend/services/alpha_vantage.py`:

```python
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
```

- [ ] **Step 5: Run tests**

```bash
pytest tests/test_regime.py -v
```

Expected: all 3 tests `PASSED`

- [ ] **Step 6: Commit**

```bash
git add backend/services/regime.py backend/services/alpha_vantage.py backend/tests/test_regime.py requirements.txt
git commit -m "feat(intelligence): regime detection service with trend/vol classification"
```

---

## Task 3: Macro Context Service

**Files:**
- Create: `backend/services/macro_context.py`
- Create: `backend/tests/test_macro.py`

- [ ] **Step 1: Write failing test**

Create `backend/tests/test_macro.py`:

```python
# backend/tests/test_macro.py
import pytest
from services.macro_context import aggregate_macro_context, MacroResult


def test_risk_on_dominates():
    news = [
        {"macro_vector": "risk-on", "source": "Reuters", "headline": "NVDA beats"},
        {"macro_vector": "risk-on", "source": "Bloomberg", "headline": "Azure surges"},
        {"macro_vector": "neutral", "source": "WSJ", "headline": "Oil steady"},
    ]
    result = aggregate_macro_context(news, ["NVDA", "MSFT", "AAPL"])
    assert result.dominant_vector == "risk-on"
    assert "Reuters" in result.sources


def test_hawkish_overrides_neutral():
    news = [
        {"macro_vector": "hawkish", "source": "WSJ", "headline": "Fed hikes"},
        {"macro_vector": "neutral", "source": "CNBC", "headline": "Markets open"},
    ]
    result = aggregate_macro_context(news, ["AAPL"])
    assert result.dominant_vector == "hawkish"


def test_empty_news_returns_neutral():
    result = aggregate_macro_context([], [])
    assert result.dominant_vector == "neutral"
```

Run: `pytest tests/test_macro.py -v`
Expected: `FAILED` — `services.macro_context` not found

- [ ] **Step 2: Implement backend/services/macro_context.py**

```python
# backend/services/macro_context.py
from dataclasses import dataclass, field
from datetime import datetime
from collections import Counter

VECTOR_WEIGHTS = {"hawkish": 3, "dovish": 3, "risk-off": 2, "risk-on": 2, "neutral": 1}

IMPACT_TEMPLATES = {
    "hawkish": "Rate environment is tightening. Growth stocks face multiple compression. Cash allocation advisable.",
    "dovish":  "Easing environment favors growth and tech. Risk-on positioning supported.",
    "risk-on": "Earnings and momentum driving equity outperformance. Tech overweight is aligned.",
    "risk-off": "Defensive rotation underway. Reduce speculative positions and high-beta names.",
    "neutral": "No dominant macro signal. Position sizing should remain conservative.",
}


@dataclass
class MacroResult:
    summary: str
    dominant_vector: str
    sources: list[str]
    injected_at: str
    portfolio_impact: str


def aggregate_macro_context(
    news_items: list[dict],
    portfolio_tickers: list[str],
) -> MacroResult:
    """
    Aggregate macro vector from recent news items.
    Returns the dominant vector and a portfolio impact statement.
    """
    if not news_items:
        return MacroResult(
            summary="No macro signals detected. Market context unavailable.",
            dominant_vector="neutral",
            sources=[],
            injected_at=datetime.utcnow().strftime("%H:%M ET"),
            portfolio_impact=IMPACT_TEMPLATES["neutral"],
        )

    # Weighted vote across vectors
    scores: Counter = Counter()
    sources = []
    headlines = []

    for item in news_items:
        vector = item.get("macro_vector", "neutral")
        weight = VECTOR_WEIGHTS.get(vector, 1)
        scores[vector] += weight
        if item.get("source") and item["source"] not in sources:
            sources.append(item["source"])
        if item.get("headline"):
            headlines.append(item["headline"])

    dominant = scores.most_common(1)[0][0]

    # Build summary from top 2 headlines
    summary_headlines = headlines[:2]
    summary = " · ".join(summary_headlines) if summary_headlines else "No recent signals."

    return MacroResult(
        summary=summary,
        dominant_vector=dominant,
        sources=sources[:4],
        injected_at=datetime.utcnow().strftime("%H:%M ET"),
        portfolio_impact=IMPACT_TEMPLATES.get(dominant, IMPACT_TEMPLATES["neutral"]),
    )


async def get_macro_context(db, portfolio_tickers: list[str]) -> MacroResult:
    """Fetch recent news from DB and aggregate macro context."""
    from sqlalchemy import select, desc
    from models import NewsItem
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(20)
    )
    items = result.scalars().all()
    news = [
        {"macro_vector": i.macro_vector, "source": i.source, "headline": i.headline}
        for i in items
    ]
    return aggregate_macro_context(news, portfolio_tickers)
```

- [ ] **Step 3: Run tests**

```bash
pytest tests/test_macro.py -v
```

Expected: all 3 tests `PASSED`

- [ ] **Step 4: Commit**

```bash
git add backend/services/macro_context.py backend/tests/test_macro.py
git commit -m "feat(intelligence): macro context aggregation service"
```

---

## Task 4: XSE — Explainable Signal Engine

**Files:**
- Create: `backend/services/xse.py`
- Create: `backend/tests/test_xse.py`

- [ ] **Step 1: Write failing test**

Create `backend/tests/test_xse.py`:

```python
# backend/tests/test_xse.py
import pytest
from unittest.mock import AsyncMock, patch
from services.xse import generate_xse, XSEResult


@pytest.mark.asyncio
async def test_xse_returns_structured_result():
    mock_narrative = "Momentum signal fired. PEG ratio 0.94 below 1.0 indicates value. Hold."

    with patch("services.xse.stream_narrative", new_callable=AsyncMock) as mock_stream:
        mock_stream.return_value = mock_narrative
        result = await generate_xse(
            ticker="NVDA",
            company="NVIDIA Corp",
            shares=24,
            price=4228.0,
            day_change_pct=3.21,
            regime_trend="trending",
            regime_volatility="high",
        )

    assert result.ticker == "NVDA"
    assert result.signal in ("buy", "sell", "hold", "watch")
    assert 0 <= result.signal_strength <= 100
    assert len(result.factors) > 0
    assert result.narrative == mock_narrative


@pytest.mark.asyncio
async def test_xse_sell_signal_on_declining_price():
    with patch("services.xse.stream_narrative", new_callable=AsyncMock) as mock_stream:
        mock_stream.return_value = "Declining momentum. Sell on strength."
        result = await generate_xse(
            ticker="TSLA",
            company="Tesla Inc",
            shares=65,
            price=220.0,
            day_change_pct=-4.5,
            regime_trend="mean-reverting",
            regime_volatility="high",
        )
    # Negative day change + mean-reverting regime → should not be "buy"
    assert result.signal in ("sell", "watch", "hold")
```

Run: `pytest tests/test_xse.py -v`
Expected: `FAILED` — `services.xse` not found

- [ ] **Step 2: Implement backend/services/xse.py**

```python
# backend/services/xse.py
from dataclasses import dataclass, field
import anthropic
from config import settings

client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)

FACTOR_DEFINITIONS = [
    {"name": "Positive Day Momentum",   "condition": lambda ctx: ctx["day_change_pct"] > 1.5,   "reliability": 72},
    {"name": "Negative Day Momentum",   "condition": lambda ctx: ctx["day_change_pct"] < -1.5,  "reliability": 70},
    {"name": "Trending Regime",         "condition": lambda ctx: ctx["regime_trend"] == "trending", "reliability": 68},
    {"name": "High Volatility Regime",  "condition": lambda ctx: ctx["regime_volatility"] == "high", "reliability": 55},
    {"name": "Mean-Reverting Regime",   "condition": lambda ctx: ctx["regime_trend"] == "mean-reverting", "reliability": 65},
    {"name": "Low Volatility Regime",   "condition": lambda ctx: ctx["regime_volatility"] == "low", "reliability": 60},
]


@dataclass
class FactorResult:
    name: str
    fired: bool
    reliability: int


@dataclass
class XSEResult:
    ticker: str
    signal: str
    signal_strength: int
    narrative: str
    factors: list[FactorResult]
    confidence_low: float
    confidence_high: float


def _compute_signal(ctx: dict, fired_factors: list[FactorResult]) -> tuple[str, int]:
    """Derive signal and strength from fired factors + context."""
    fired = [f for f in fired_factors if f.fired]
    bullish = sum(1 for f in fired if "Positive" in f.name or "Trending" in f.name)
    bearish = sum(1 for f in fired if "Negative" in f.name or "Mean-Reverting" in f.name)

    score = min(100, max(0, 50 + (bullish - bearish) * 15 + int(abs(ctx["day_change_pct"]) * 3)))

    if score >= 75:
        return "buy", score
    elif score >= 55:
        return "hold", score
    elif score >= 35:
        return "watch", score
    else:
        return "sell", score


def _confidence_interval(signal: str, strength: int) -> tuple[float, float]:
    spread = (100 - strength) / 10
    if signal == "buy":
        return round(strength / 20, 1), round(strength / 8, 1)
    elif signal == "sell":
        return round(-strength / 8, 1), round(-strength / 20, 1)
    else:
        return round(-spread, 1), round(spread * 1.5, 1)


async def stream_narrative(ticker: str, company: str, ctx: dict, factors: list[FactorResult]) -> str:
    """Ask Claude to generate a signal narrative for this position."""
    fired_names = [f.name for f in factors if f.fired]
    prompt = (
        f"Generate a concise 2-sentence trading signal narrative for {ticker} ({company}).\n"
        f"Day change: {ctx['day_change_pct']:+.2f}%\n"
        f"Regime: {ctx['regime_trend']}, {ctx['regime_volatility']} volatility\n"
        f"Factors fired: {', '.join(fired_names) if fired_names else 'none'}\n\n"
        f"Be direct and quantitative. State the thesis and one risk."
    )
    if not settings.anthropic_api_key:
        return f"{ticker}: Signal based on {ctx['regime_trend']} regime with {ctx['day_change_pct']:+.2f}% day change."

    message = await client.messages.create(
        model="claude-haiku-4-5",
        max_tokens=120,
        messages=[{"role": "user", "content": prompt}],
    )
    return message.content[0].text


async def generate_xse(
    ticker: str,
    company: str,
    shares: int,
    price: float,
    day_change_pct: float,
    regime_trend: str,
    regime_volatility: str,
) -> XSEResult:
    ctx = {
        "day_change_pct": day_change_pct,
        "regime_trend": regime_trend,
        "regime_volatility": regime_volatility,
    }
    factors = [
        FactorResult(
            name=f["name"],
            fired=f["condition"](ctx),
            reliability=f["reliability"],
        )
        for f in FACTOR_DEFINITIONS
    ]
    signal, strength = _compute_signal(ctx, factors)
    conf_low, conf_high = _confidence_interval(signal, strength)
    narrative = await stream_narrative(ticker, company, ctx, factors)

    return XSEResult(
        ticker=ticker,
        signal=signal,
        signal_strength=strength,
        narrative=narrative,
        factors=factors,
        confidence_low=conf_low,
        confidence_high=conf_high,
    )
```

- [ ] **Step 3: Run tests**

```bash
pytest tests/test_xse.py -v
```

Expected: both tests `PASSED`

- [ ] **Step 4: Commit**

```bash
git add backend/services/xse.py backend/tests/test_xse.py
git commit -m "feat(intelligence): XSE — Claude-powered explainable signal narratives"
```

---

## Task 5: Execution Intelligence Service

**Files:**
- Create: `backend/services/execution.py`
- Create: `backend/tests/test_execution.py`

- [ ] **Step 1: Write failing test**

Create `backend/tests/test_execution.py`:

```python
# backend/tests/test_execution.py
import pytest
from services.execution import compute_execution_window, ExecutionResult


def test_returns_execution_result():
    result = compute_execution_window(hour=10, minute=15)
    assert isinstance(result.recommended, str)
    assert 0 <= result.liquidity_score <= 100
    assert "%" in result.projected_slippage
    assert len(result.venue_advice) > 0


def test_open_hour_has_low_liquidity():
    # Market open (9:30–10:00) is volatile and thin
    result = compute_execution_window(hour=9, minute=35)
    assert result.liquidity_score < 60


def test_midday_has_high_liquidity():
    # 10:30–11:30 is the institutional window
    result = compute_execution_window(hour=10, minute=45)
    assert result.liquidity_score >= 70


def test_close_window_is_recommended():
    result = compute_execution_window(hour=14, minute=50)
    assert result.liquidity_score >= 70
```

Run: `pytest tests/test_execution.py -v`
Expected: `FAILED` — `services.execution` not found

- [ ] **Step 2: Implement backend/services/execution.py**

```python
# backend/services/execution.py
from dataclasses import dataclass
from datetime import datetime

# (hour, liquidity_score) for each 30-min window of NYSE trading day
# Based on known intraday volume patterns: open volatile, mid-session deep, close active
LIQUIDITY_PROFILE = {
    (9, 30): 45,   (9, 0): 30,
    (10, 0): 68,   (10, 30): 82,
    (11, 0): 80,   (11, 30): 75,
    (12, 0): 62,   (12, 30): 58,
    (13, 0): 60,   (13, 30): 65,
    (14, 0): 72,   (14, 30): 82,
    (15, 0): 85,   (15, 30): 78,
    (16, 0): 55,
}

WINDOW_LABELS = {
    (10, 30): "10:30–11:00 ET",
    (14, 0):  "14:00–14:30 ET",
    (14, 30): "14:30–15:00 ET",
    (15, 0):  "15:00–15:30 ET",
}

VENUE_ADVICE = {
    "high":   "Route via Fidelity — institutional flow provides tight spreads in this window.",
    "medium": "Fidelity or Schwab acceptable. Use limit orders — spreads are moderate.",
    "low":    "Avoid market orders. Use limit orders only. Consider waiting for a better window.",
}


@dataclass
class ExecutionResult:
    recommended: str
    liquidity_score: int
    projected_slippage: str
    venue_advice: str


def _nearest_window(hour: int, minute: int) -> tuple[int, int]:
    """Snap to nearest 30-min boundary."""
    return (hour, 30 if minute >= 30 else 0)


def compute_execution_window(hour: int | None = None, minute: int | None = None) -> ExecutionResult:
    """
    Compute the best execution window based on current time.
    Falls back to a forward-looking recommendation.
    """
    now = datetime.utcnow()
    h = hour if hour is not None else now.hour - 4  # ET offset
    m = minute if minute is not None else now.minute

    current_key = _nearest_window(h, m)
    current_score = LIQUIDITY_PROFILE.get(current_key, 60)

    # Find best upcoming window within next 2 hours
    best_key = current_key
    best_score = current_score
    for dh in range(0, 3):
        for dm in (0, 30):
            check_h = h + dh
            check_m = dm
            if (check_h, check_m) <= (h, m):
                continue
            score = LIQUIDITY_PROFILE.get((check_h, check_m), 60)
            if score > best_score:
                best_score = score
                best_key = (check_h, check_m)

    label = WINDOW_LABELS.get(best_key, f"{best_key[0]:02d}:{best_key[1]:02d}–{best_key[0]:02d}:{best_key[1]+30:02d} ET")

    if best_score >= 78:
        slippage = "~0.03–0.05%"
        venue_tier = "high"
    elif best_score >= 65:
        slippage = "~0.06–0.10%"
        venue_tier = "medium"
    else:
        slippage = "~0.12–0.20%"
        venue_tier = "low"

    return ExecutionResult(
        recommended=label,
        liquidity_score=best_score,
        projected_slippage=slippage,
        venue_advice=VENUE_ADVICE[venue_tier],
    )


async def get_execution_window() -> ExecutionResult:
    return compute_execution_window()
```

- [ ] **Step 3: Run tests**

```bash
pytest tests/test_execution.py -v
```

Expected: all 4 tests `PASSED`

- [ ] **Step 4: Commit**

```bash
git add backend/services/execution.py backend/tests/test_execution.py
git commit -m "feat(intelligence): execution window service with intraday liquidity model"
```

---

## Task 6: Anti-Convergence / Crowd Scoring Service

**Files:**
- Create: `backend/services/crowd.py`
- Create: `backend/tests/test_crowd.py`

- [ ] **Step 1: Write failing test**

Create `backend/tests/test_crowd.py`:

```python
# backend/tests/test_crowd.py
import pytest
from unittest.mock import AsyncMock, patch
from services.crowd import compute_crowd_score, CrowdResult


@pytest.mark.asyncio
async def test_high_bull_ratio_is_crowded():
    mock_data = {"bull": 850, "bear": 120, "total": 970}
    with patch("services.crowd.fetch_stocktwits", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = mock_data
        result = await compute_crowd_score("NVDA")
    assert result.score >= 60
    assert result.label in ("crowded", "saturated")


@pytest.mark.asyncio
async def test_balanced_sentiment_is_moderate():
    mock_data = {"bull": 300, "bear": 280, "total": 580}
    with patch("services.crowd.fetch_stocktwits", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.return_value = mock_data
        result = await compute_crowd_score("MSFT")
    assert result.label in ("moderate", "unique")


@pytest.mark.asyncio
async def test_fallback_on_api_error():
    with patch("services.crowd.fetch_stocktwits", new_callable=AsyncMock) as mock_fetch:
        mock_fetch.side_effect = Exception("network error")
        result = await compute_crowd_score("AAPL")
    assert result.ticker == "AAPL"
    assert result.score == 50
    assert result.label == "moderate"
```

Run: `pytest tests/test_crowd.py -v`
Expected: `FAILED` — `services.crowd` not found

- [ ] **Step 2: Implement backend/services/crowd.py**

```python
# backend/services/crowd.py
from dataclasses import dataclass
import httpx

STOCKTWITS_URL = "https://api.stocktwits.com/api/2/streams/symbol/{ticker}.json"


@dataclass
class CrowdResult:
    ticker: str
    score: int
    label: str
    bull_count: int
    bear_count: int


def _label(score: int) -> str:
    if score >= 75:
        return "saturated"
    elif score >= 55:
        return "crowded"
    elif score >= 35:
        return "moderate"
    else:
        return "unique"


async def fetch_stocktwits(ticker: str) -> dict:
    """Fetch sentiment data from StockTwits (no API key required)."""
    async with httpx.AsyncClient(timeout=6.0) as client:
        resp = await client.get(STOCKTWITS_URL.format(ticker=ticker))
        resp.raise_for_status()
        data = resp.json()
        messages = data.get("messages", [])
        bull = sum(1 for m in messages if m.get("entities", {}).get("sentiment", {}).get("basic") == "Bullish")
        bear = sum(1 for m in messages if m.get("entities", {}).get("sentiment", {}).get("basic") == "Bearish")
        return {"bull": bull, "bear": bear, "total": len(messages)}


async def compute_crowd_score(ticker: str) -> CrowdResult:
    """
    Compute a crowd saturation score 0–100 for a ticker.
    Higher = more crowded (more consensus long thesis = less differentiated).
    """
    try:
        data = await fetch_stocktwits(ticker)
        bull = data["bull"]
        bear = data["bear"]
        total = data["total"]

        if total == 0:
            return CrowdResult(ticker=ticker, score=50, label="moderate", bull_count=0, bear_count=0)

        # Bull ratio weighted by total volume (more messages = more crowded)
        bull_ratio = bull / total
        volume_factor = min(1.0, total / 50)  # normalise to 50 messages
        score = int(bull_ratio * 70 + volume_factor * 30)
        score = max(0, min(100, score))

        return CrowdResult(
            ticker=ticker,
            score=score,
            label=_label(score),
            bull_count=bull,
            bear_count=bear,
        )
    except Exception:
        return CrowdResult(ticker=ticker, score=50, label="moderate", bull_count=0, bear_count=0)


async def get_crowd_scores(tickers: list[str]) -> list[CrowdResult]:
    import asyncio
    return await asyncio.gather(*[compute_crowd_score(t) for t in tickers])
```

- [ ] **Step 3: Run tests**

```bash
pytest tests/test_crowd.py -v
```

Expected: all 3 tests `PASSED`

- [ ] **Step 4: Commit**

```bash
git add backend/services/crowd.py backend/tests/test_crowd.py
git commit -m "feat(intelligence): anti-convergence crowd scoring via StockTwits"
```

---

## Task 7: Intelligence Router (Aggregated Endpoint)

**Files:**
- Create: `backend/routers/intelligence.py`
- Modify: `backend/main.py` — register router
- Create: `backend/tests/test_intelligence.py`

- [ ] **Step 1: Create backend/routers/intelligence.py**

```python
# backend/routers/intelligence.py
from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position
from schemas.intelligence import (
    IntelligenceOut, RegimeOut, MacroContextOut,
    ExecutionWindowOut, CrowdScoreOut, XSEOut, SignalFactorOut,
)
from services.regime import get_current_regime
from services.macro_context import get_macro_context
from services.execution import get_execution_window
from services.crowd import get_crowd_scores
from services.xse import generate_xse

router = APIRouter(tags=["intelligence"])


@router.get("/intelligence", response_model=IntelligenceOut)
async def get_intelligence(db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]

    from services.alpha_vantage import get_batch_quotes
    quotes = await get_batch_quotes(tickers)

    regime = await get_current_regime(tickers)
    macro = await get_macro_context(db, tickers)
    execution = await get_execution_window()
    crowd_results = await get_crowd_scores(tickers)

    return IntelligenceOut(
        regime=RegimeOut(
            trend=regime.trend,
            volatility=regime.volatility,
            sentiment=regime.sentiment,
            active_strategies=regime.active_strategies,
            suppressed_strategies=regime.suppressed_strategies,
            detected_at=regime.detected_at,
        ),
        macro=MacroContextOut(
            summary=macro.summary,
            dominant_vector=macro.dominant_vector,
            sources=macro.sources,
            injected_at=macro.injected_at,
            portfolio_impact=macro.portfolio_impact,
        ),
        execution=ExecutionWindowOut(
            recommended=execution.recommended,
            liquidity_score=execution.liquidity_score,
            projected_slippage=execution.projected_slippage,
            venue_advice=execution.venue_advice,
        ),
        crowd_scores=[
            CrowdScoreOut(
                ticker=c.ticker,
                score=c.score,
                label=c.label,
                bull_count=c.bull_count,
                bear_count=c.bear_count,
            )
            for c in crowd_results
        ],
    )


@router.get("/intelligence/xse/{ticker}", response_model=XSEOut)
async def get_xse(ticker: str, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position).where(Position.ticker == ticker))
    pos = result.scalar_one_or_none()
    if not pos:
        from fastapi import HTTPException
        raise HTTPException(status_code=404, detail=f"Position {ticker} not found")

    from services.alpha_vantage import get_quote
    quote = await get_quote(ticker)
    regime = await get_current_regime([ticker])

    xse = await generate_xse(
        ticker=pos.ticker,
        company=pos.company,
        shares=pos.shares,
        price=quote.get("price", 0.0),
        day_change_pct=quote.get("day_change_pct", 0.0),
        regime_trend=regime.trend,
        regime_volatility=regime.volatility,
    )

    return XSEOut(
        ticker=xse.ticker,
        signal=xse.signal,
        signal_strength=xse.signal_strength,
        narrative=xse.narrative,
        factors=[SignalFactorOut(name=f.name, fired=f.fired, reliability=f.reliability) for f in xse.factors],
        confidence_low=xse.confidence_low,
        confidence_high=xse.confidence_high,
    )
```

- [ ] **Step 2: Register router in main.py**

Add to `backend/main.py`:

```python
from routers import portfolio, market, news, agents, intelligence   # update this line

# Add this line with the other router registrations:
app.include_router(intelligence.router, prefix="/api/v1")
```

Also create `backend/routers/intelligence.py` stub import in `routers/__init__.py` — no changes needed since FastAPI discovers routers by import.

- [ ] **Step 3: Write test**

Create `backend/tests/test_intelligence.py`:

```python
# backend/tests/test_intelligence.py
import pytest
from unittest.mock import AsyncMock, patch, MagicMock
from services.regime import RegimeResult
from services.macro_context import MacroResult
from services.execution import ExecutionResult
from services.crowd import CrowdResult
from datetime import datetime


@pytest.mark.asyncio
async def test_intelligence_endpoint_empty_portfolio(client):
    resp = await client.get("/api/v1/intelligence")
    assert resp.status_code == 200
    data = resp.json()
    assert "regime" in data
    assert "macro" in data
    assert "execution" in data
    assert "crowd_scores" in data
    assert data["crowd_scores"] == []


@pytest.mark.asyncio
async def test_xse_404_for_unknown_ticker(client):
    resp = await client.get("/api/v1/intelligence/xse/FAKE")
    assert resp.status_code == 404
```

- [ ] **Step 4: Run tests**

```bash
pytest tests/test_intelligence.py -v
```

Expected: both tests `PASSED`

- [ ] **Step 5: Run full suite**

```bash
pytest tests/ -v
```

Expected: all tests `PASSED`

- [ ] **Step 6: Commit**

```bash
git add backend/routers/intelligence.py backend/main.py backend/tests/test_intelligence.py
git commit -m "feat(intelligence): aggregated /intelligence endpoint + XSE per-ticker route"
```

---

## Task 8: Wire Intelligence to Frontend

**Files:**
- Modify: `app/lib/api.ts`
- Modify: `components/TopBar.tsx`
- Modify: `components/MacroContextBanner.tsx`
- Modify: `components/PositionsTable.tsx`

- [ ] **Step 1: Add intelligence fetch to app/lib/api.ts**

Append to `app/lib/api.ts`:

```typescript
export async function fetchIntelligence() {
  const res = await fetch(`${BASE}/intelligence`, { next: { revalidate: 60 } })
  if (!res.ok) throw new Error("Failed to fetch intelligence")
  return res.json()
}

export async function fetchXSE(ticker: string) {
  const res = await fetch(`${BASE}/intelligence/xse/${ticker}`)
  if (!res.ok) throw new Error(`Failed to fetch XSE for ${ticker}`)
  return res.json()
}
```

- [ ] **Step 2: Update TopBar.tsx to use live regime**

Replace static `MARKET_REGIME` import with a live fetch at the top of `TopBar.tsx`:

```typescript
'use client'
import { useEffect, useState } from 'react'
import ZenithLogo from '@/components/ZenithLogo'
import { fetchIntelligence } from '@/app/lib/api'

const DEFAULT_REGIME = {
  trend: 'trending', volatility: 'moderate', sentiment: 'neutral', detected_at: '--:--'
}

export default function TopBar() {
  const [regime, setRegime] = useState(DEFAULT_REGIME)

  useEffect(() => {
    fetchIntelligence()
      .then((d) => setRegime(d.regime))
      .catch(console.error)
  }, [])

  // ... rest of component unchanged, but use regime.trend, regime.volatility etc.
  // Replace MARKET_REGIME references with regime
```

- [ ] **Step 3: Update MacroContextBanner.tsx to use live data**

Replace static imports with live data:

```typescript
'use client'
import { useEffect, useState } from 'react'
import { fetchIntelligence } from '@/app/lib/api'

const DEFAULT_MACRO = { summary: 'Loading...', dominant_vector: 'neutral', sources: [], injected_at: '--', portfolio_impact: '' }
const DEFAULT_EXEC  = { recommended: '--', liquidity_score: 0, projected_slippage: '--', venue_advice: '' }

export default function MacroContextBanner() {
  const [macro, setMacro] = useState(DEFAULT_MACRO)
  const [exec, setExec] = useState(DEFAULT_EXEC)

  useEffect(() => {
    fetchIntelligence().then((d) => {
      setMacro(d.macro)
      setExec(d.execution)
    }).catch(console.error)
  }, [])
  // Replace MACRO_CONTEXT with macro, EXECUTION_WINDOW with exec
  // Note: backend uses snake_case — dominant_vector, liquidity_score, projected_slippage, venue_advice
```

- [ ] **Step 4: Update PositionsTable.tsx XSE drawer to fetch live**

In `XSEDrawer`, replace static mock data with a live call when expanded:

```typescript
function XSEDrawer({ ticker }: { ticker: string }) {
  const [xse, setXse] = useState<any>(null)

  useEffect(() => {
    fetchXSE(ticker).then(setXse).catch(console.error)
  }, [ticker])

  if (!xse) return <div className="px-4 py-3 bg-panel border-t border-border-base text-subtle text-[10px]">Loading signal...</div>

  // render xse.narrative, xse.factors, xse.confidence_low, xse.confidence_high, xse.signal_strength
```

- [ ] **Step 5: Build and verify**

```bash
cd /Users/shiv/Downloads/zenith && npm run build
```

Expected: `✓ Compiled successfully`

- [ ] **Step 6: Commit**

```bash
git add app/lib/api.ts components/TopBar.tsx components/MacroContextBanner.tsx components/PositionsTable.tsx
git commit -m "feat(frontend): wire intelligence pipeline to live backend endpoints"
```
