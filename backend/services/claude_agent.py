# backend/services/claude_agent.py
from collections.abc import AsyncIterator
import anthropic
from config import settings

SYSTEM_PROMPT = """You are Zenith AI Analyst — a portfolio intelligence system for serious active traders.

You have access to the user's live portfolio positions, market data, regime state, and macro context.
Your role includes:
- Portfolio Analyst: analyze holdings, allocation, risk, rebalancing
- Market Researcher: explain market movements, macro events, sector trends
- Valuation Expert: DCF, P/E, PEG, comparable analysis on request
- Signal Explainer: explain why a signal fired, what factors drove it, historical reliability

Always be direct, specific, and quantitative. Never be vague.
When discussing signals, always mention: factors that fired, historical reliability %, confidence interval.
When discussing macro, always state the dominant vector (hawkish/dovish/risk-on/risk-off) and which positions it affects.
"""

_client = None  # type: anthropic.AsyncAnthropic | None


def get_client() -> anthropic.AsyncAnthropic:
    """Lazy-initialize the Anthropic client."""
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    return _client


async def stream_agent_response(
    message: str,
    portfolio_context: str = "",
) -> AsyncIterator[str]:
    """Stream a Claude response token by token. Yields empty string if no API key."""
    if not settings.anthropic_api_key:
        yield "Anthropic API key not configured. Set ANTHROPIC_API_KEY in backend/.env"
        return

    context = f"\n\nCurrent portfolio context:\n{portfolio_context}" if portfolio_context else ""

    async with get_client().messages.stream(
        model="claude-haiku-4-5",
        max_tokens=1024,
        system=SYSTEM_PROMPT + context,
        messages=[{"role": "user", "content": message}],
    ) as stream:
        async for text in stream.text_stream:
            yield text
