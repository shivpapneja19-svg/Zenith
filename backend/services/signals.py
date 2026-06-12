# backend/services/signals.py
# Computes technical signals from yfinance price history.
# Indicators: RSI(14), 20-day momentum, 50-day trend, volume surge.
import asyncio
import time
import yfinance as yf

# Cache signal results per ticker (TTL: 5 min)
_signal_cache: dict[str, dict] = {}
_CACHE_TTL = 300

# Private companies — no exchange data, fixed narrative
_PRIVATE_SIGNALS: dict[str, dict] = {
    "SPACEX": {
        "signal": "hold",
        "signalStrength": 72,
        "signalNarrative": (
            "Private security — no public market data. Latest secondary market valuation ~$350B "
            "($210/share). Starship achieving full reusability and Starlink generating ~$8B ARR "
            "are the key value drivers. No liquidity until IPO or secondary sale."
        ),
        "signalFactors": [
            {"name": "Starlink ARR ~$8B (est.)",         "fired": True,  "reliability": 70},
            {"name": "Starship full reusability achieved", "fired": True,  "reliability": 80},
            {"name": "No public price discovery",          "fired": True,  "reliability": 100},
            {"name": "IPO timeline unknown",               "fired": False, "reliability": 50},
        ],
        "confidenceInterval": [-15.0, 40.0],
        "crowdScore": 45,
        "crowdLabel": "moderate",
    },
}


# ─── Indicator math ───────────────────────────────────────────────────────────

def _rsi(closes: list[float], period: int = 14) -> float:
    if len(closes) < period + 1:
        return 50.0
    gains, losses = [], []
    for i in range(1, len(closes)):
        diff = closes[i] - closes[i - 1]
        gains.append(max(diff, 0))
        losses.append(max(-diff, 0))
    avg_gain = sum(gains[-period:]) / period
    avg_loss = sum(losses[-period:]) / period
    if avg_loss == 0:
        return 100.0
    rs = avg_gain / avg_loss
    return round(100 - (100 / (1 + rs)), 1)


def _momentum_pct(closes: list[float], period: int = 20) -> float:
    if len(closes) < period + 1:
        return 0.0
    return round((closes[-1] - closes[-(period + 1)]) / closes[-(period + 1)] * 100, 2)


def _above_sma(closes: list[float], period: int = 50) -> bool:
    if len(closes) < period:
        return False
    sma = sum(closes[-period:]) / period
    return closes[-1] > sma


def _volume_surge(volumes: list[float], lookback: int = 20) -> bool:
    if len(volumes) < lookback + 1:
        return False
    avg_vol = sum(volumes[-lookback - 1:-1]) / lookback
    return volumes[-1] > avg_vol * 1.5 if avg_vol else False


# ─── Signal derivation ────────────────────────────────────────────────────────

def _derive_signal(rsi: float, momentum: float, above_sma: bool, vol_surge: bool) -> dict:
    """Combine indicators into a signal, strength, narrative, and factors."""
    factors = [
        {
            "name": f"RSI {'Oversold (<30)' if rsi < 30 else 'Overbought (>70)' if rsi > 70 else 'Neutral (30–70)'}",
            "fired": rsi < 35 or rsi > 65,
            "reliability": 62,
        },
        {
            "name": f"20-Day Momentum ({momentum:+.1f}%)",
            "fired": abs(momentum) > 5,
            "reliability": 71,
        },
        {
            "name": "Trading Above 50-Day SMA",
            "fired": above_sma,
            "reliability": 68,
        },
        {
            "name": "Volume Surge (>1.5× avg)",
            "fired": vol_surge,
            "reliability": 58,
        },
    ]

    fired_count = sum(1 for f in factors if f["fired"])

    # Strong buy: strong momentum + above SMA + not overbought
    if momentum > 8 and above_sma and rsi < 72:
        signal, strength = "strong-buy", min(85 + fired_count * 2, 95)
        narrative = (
            f"Strong bullish setup: {momentum:+.1f}% 20-day momentum with price above 50-SMA. "
            f"RSI at {rsi:.0f} — not yet overbought. "
            f"{'Volume confirms move.' if vol_surge else 'Watch for volume confirmation.'}"
        )
    # Buy: positive momentum, above SMA
    elif momentum > 3 and above_sma and rsi < 68:
        signal, strength = "buy", min(65 + fired_count * 3, 82)
        narrative = (
            f"Bullish bias: {momentum:+.1f}% momentum, price holding above 50-SMA. "
            f"RSI at {rsi:.0f} leaves room to run. "
            f"{'Volume surge adds conviction.' if vol_surge else 'Low-conviction volume — trail stops tightly.'}"
        )
    # Overbought — hold or trim
    elif rsi > 72:
        signal, strength = "hold", 55
        narrative = (
            f"Overbought: RSI at {rsi:.0f} signals extended conditions. "
            f"Momentum still {momentum:+.1f}% but risk/reward deteriorating. "
            f"Hold existing; avoid adding. Set trailing stop below recent swing low."
        )
    # Sell: negative momentum, below SMA
    elif momentum < -5 and not above_sma:
        signal, strength = "sell", min(60 + fired_count * 3, 80)
        narrative = (
            f"Bearish: {momentum:+.1f}% 20-day momentum with price below 50-SMA. "
            f"RSI at {rsi:.0f}. "
            f"{'High volume confirms distribution.' if vol_surge else 'Consider reducing on next bounce.'}"
        )
    # Oversold — watch for reversal
    elif rsi < 32:
        signal, strength = "watch", 50
        narrative = (
            f"Oversold: RSI at {rsi:.0f} — potential reversal setup. "
            f"Momentum at {momentum:+.1f}%. Wait for price to reclaim 50-SMA before adding."
        )
    # Default hold
    else:
        signal, strength = "hold", 50
        narrative = (
            f"Neutral: RSI {rsi:.0f}, momentum {momentum:+.1f}%. "
            f"{'Above' if above_sma else 'Below'} 50-SMA. No strong directional signal — hold and monitor."
        )

    # Crowd score: proxy via RSI + momentum (highly overbought + strong momentum = crowded)
    crowd_score = min(int((rsi / 100 * 50) + (min(max(momentum, -20), 20) + 20) / 40 * 50), 100)
    crowd_label = "very crowded" if crowd_score > 75 else "crowded" if crowd_score > 55 else "moderate" if crowd_score > 35 else "contrarian"

    # Confidence interval based on RSI distance from extremes
    margin = round(abs(50 - rsi) / 10, 1)
    ci = [round(-margin - 1, 1), round(margin + 3, 1)]

    return {
        "signal": signal,
        "signalStrength": strength,
        "signalNarrative": narrative,
        "signalFactors": factors,
        "confidenceInterval": ci,
        "crowdScore": crowd_score,
        "crowdLabel": crowd_label,
    }


# ─── Public API ───────────────────────────────────────────────────────────────

def _compute_signal_sync(ticker: str) -> dict:
    try:
        df = yf.Ticker(ticker).history(period="3mo")
        if df.empty or len(df) < 15:
            raise ValueError("Insufficient history")

        closes = df["Close"].tolist()
        volumes = df["Volume"].tolist()

        rsi = _rsi(closes)
        momentum = _momentum_pct(closes)
        above_sma = _above_sma(closes)
        vol_surge = _volume_surge(volumes)

        return _derive_signal(rsi, momentum, above_sma, vol_surge)
    except Exception:
        return {
            "signal": "hold",
            "signalStrength": 50,
            "signalNarrative": "Insufficient price history to compute signal.",
            "signalFactors": [],
            "confidenceInterval": [0.0, 0.0],
            "crowdScore": 50,
            "crowdLabel": "moderate",
        }


async def get_signal(ticker: str) -> dict:
    # Private companies — return fixed signal, no history fetch
    if ticker in _PRIVATE_SIGNALS:
        return _PRIVATE_SIGNALS[ticker]
    cached = _signal_cache.get(ticker)
    if cached and time.time() - cached.get("_ts", 0) < _CACHE_TTL:
        return {k: v for k, v in cached.items() if k != "_ts"}
    result = await asyncio.to_thread(_compute_signal_sync, ticker)
    _signal_cache[ticker] = {**result, "_ts": time.time()}
    return result


async def get_batch_signals(tickers: list[str]) -> dict[str, dict]:
    results = await asyncio.gather(*[get_signal(t) for t in tickers])
    return dict(zip(tickers, results))
