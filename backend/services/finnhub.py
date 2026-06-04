# backend/services/finnhub.py
from datetime import datetime, timedelta, timezone
import httpx
from config import settings

BASE_URL = "https://finnhub.io/api/v1"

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
            return [
                {
                    "ticker": ticker,
                    "headline": item.get("headline", ""),
                    "source": item.get("source", ""),
                    "impact": _classify_impact(item.get("headline", "")),
                    "macro_vector": _classify_vector(item.get("headline", "")),
                    "url": item.get("url", ""),
                }
                for item in items
                if item.get("headline")
            ]
    except Exception:
        return []
