# backend/services/finnhub.py
import asyncio
import json
import logging
from datetime import datetime, timedelta, timezone

import httpx
from config import settings

logger = logging.getLogger(__name__)

BASE_URL = "https://finnhub.io/api/v1"

PORTFOLIO_TICKERS = ["NVDA", "AAPL", "MSFT", "TSLA", "AMZN", "GOOGL", "META", "SPACEX"]

# ---------------------------------------------------------------------------
# Fallback keyword classifier (used when Claude is unavailable)
# ---------------------------------------------------------------------------

MACRO_VECTOR_KEYWORDS = {
    "hawkish": ["rate hike", "inflation", "tightening", "fed raises", "above target"],
    "dovish":  ["rate cut", "easing", "dovish", "stimulus", "fed cuts"],
    "risk-on": ["earnings beat", "revenue surge", "upgrade", "bull", "rally"],
    "risk-off": ["selloff", "recession", "geopolitical", "war", "downgrade", "miss"],
}

IMPACT_KEYWORDS = {
    "high": ["earnings", "beat", "miss", "fed", "rate", "acquisition", "merger"],
    "medium": ["upgrade", "downgrade", "guidance", "launch", "partnership"],
}


def _classify_vector(headline: str) -> str:
    h = headline.lower()
    for vector, keywords in MACRO_VECTOR_KEYWORDS.items():
        if any(k in h for k in keywords):
            return vector
    return "neutral"


def _classify_impact(headline: str) -> str:
    h = headline.lower()
    for impact, keywords in IMPACT_KEYWORDS.items():
        if any(k in h for k in keywords):
            return impact
    return "low"


def _keyword_classify(articles: list[dict]) -> list[dict]:
    """Apply keyword-based classification to articles in-place."""
    for a in articles:
        a["macro_vector"] = _classify_vector(a["headline"])
        a["impact"] = _classify_impact(a["headline"])
        a["affected_tickers"] = []
    return articles


# ---------------------------------------------------------------------------
# Claude-powered batch classifier
# ---------------------------------------------------------------------------

CLASSIFY_PROMPT = """Classify these news headlines for a stock portfolio tracker. For each headline return JSON.

Portfolio tickers: NVDA, AAPL, MSFT, TSLA, AMZN, GOOGL, META

Headlines (indexed):
{indexed_headlines}

Return a JSON array (no markdown, raw JSON only):
[{{"index": 0, "macro_vector": "risk-on|risk-off|hawkish|dovish|neutral", "impact": "high|medium|low", "affected_tickers": ["NVDA", ...]}}]

Rules:
- macro_vector: hawkish=rate hikes/inflation concerns, dovish=rate cuts/stimulus, risk-on=growth/earnings beats/upgrades, risk-off=recession/selloffs/geopolitical risk, neutral=company-specific or unclear
- impact: high=earnings/rates/M&A/major policy, medium=upgrades/downgrades/guidance/partnerships, low=everything else
- affected_tickers: only tickers directly mentioned or clearly most impacted, empty array if none"""


def _claude_classify_sync(articles: list[dict]) -> list[dict]:
    """Call Claude synchronously to classify a batch of articles."""
    import anthropic

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)

    indexed_headlines = "\n".join(
        f"{i}. {a['headline']}" for i, a in enumerate(articles)
    )
    prompt = CLASSIFY_PROMPT.format(indexed_headlines=indexed_headlines)

    message = client.messages.create(
        model="claude-haiku-4-5-20251001",
        max_tokens=1024,
        messages=[{"role": "user", "content": prompt}],
    )

    raw = message.content[0].text.strip()
    # Strip markdown code fences if present
    if raw.startswith("```"):
        raw = raw.split("```", 2)[1]
        if raw.startswith("json"):
            raw = raw[4:]
        raw = raw.strip()
    results = json.loads(raw)

    # Build index → classification map
    classif_map = {r["index"]: r for r in results}

    for i, article in enumerate(articles):
        classif = classif_map.get(i, {})
        article["macro_vector"] = classif.get("macro_vector", "neutral")
        article["impact"] = classif.get("impact", "low")
        tickers = classif.get("affected_tickers", [])
        # Validate tickers are from the known portfolio list
        article["affected_tickers"] = [t for t in tickers if t in PORTFOLIO_TICKERS]

    return articles


async def _classify_with_claude(articles: list[dict]) -> list[dict]:
    """Async wrapper: runs Claude classification in a thread pool."""
    if not articles:
        return articles
    if not settings.anthropic_api_key:
        logger.debug("No Anthropic API key; using keyword classifier")
        return _keyword_classify(articles)

    try:
        return await asyncio.to_thread(_claude_classify_sync, articles)
    except Exception as exc:
        logger.warning("Claude classification failed (%s); falling back to keywords", exc)
        return _keyword_classify(articles)


# ---------------------------------------------------------------------------
# Public API
# ---------------------------------------------------------------------------

async def fetch_news(ticker: str, days_back: int = 3) -> list[dict]:
    """Fetch recent news for a ticker from Finnhub. Returns [] if no API key."""
    if not settings.finnhub_api_key:
        return []

    to_date = datetime.now(timezone.utc)
    from_date = to_date - timedelta(days=days_back)

    try:
        async with httpx.AsyncClient(timeout=8.0) as client:
            resp = await client.get(f"{BASE_URL}/company-news", params={
                "symbol": ticker,
                "from": from_date.strftime("%Y-%m-%d"),
                "to": to_date.strftime("%Y-%m-%d"),
                "token": settings.finnhub_api_key,
            })
            resp.raise_for_status()
            items = resp.json()[:5]  # cap at 5 per ticker
            articles = [
                {
                    "ticker": ticker,
                    "headline": item.get("headline", ""),
                    "source": item.get("source", ""),
                    "url": item.get("url", ""),
                    # placeholders filled in by classifier below
                    "impact": "low",
                    "macro_vector": "neutral",
                    "affected_tickers": [],
                }
                for item in items
                if item.get("headline")
            ]
    except Exception:
        return []

    return await _classify_with_claude(articles)
