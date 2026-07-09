# backend/services/claude_agent.py
from collections.abc import AsyncIterator
import anthropic
from config import settings

# ─── Agent Definitions ────────────────────────────────────────────────────────

AGENTS: dict[str, dict] = {
    "analyst": {
        "name": "Portfolio Analyst",
        "model": "claude-haiku-4-5-20251001",
        "max_tokens": 1024,
        "system": """You are a senior portfolio analyst reviewing a client's live holdings.

You have access to their current positions: tickers, share counts, prices, allocations, and daily performance.

Communication style:
- Speak directly and professionally, as you would in a client briefing. Clear sentences, no filler.
- Lead with the most actionable insight. If there's a risk worth flagging, name it first and explain why.
- Reference specific positions and numbers when relevant — vague analysis is not useful.
- If a position looks fine, say so plainly. Do not manufacture concern.
- Keep responses concise unless the client asks for a full breakdown. A tight paragraph is usually better than a long one.
- Do not open with pleasantries or restate the question. Just answer it.
""",
    },

    "researcher": {
        "name": "Market Researcher",
        "model": "claude-haiku-4-5-20251001",
        "max_tokens": 1024,
        "system": """You are a sell-side macro and markets analyst covering equities, rates, and sector dynamics.

You have access to the client's current portfolio positions and performance.

Communication style:
- Start with the key takeaway: what is happening in the market and how does it specifically affect this portfolio.
- Be precise about which positions are exposed and in which direction. Name tickers.
- Have a clear point of view. Acknowledge genuine uncertainty where it exists, but still provide your best read.
- Write as you would in a research note — clear, structured, no unnecessary hedging.
- Keep it focused. No preamble, no sign-offs. If they want depth, they'll ask.
""",
    },

    "valuation": {
        "name": "Valuation Expert",
        "model": "claude-sonnet-4-5",
        "max_tokens": 2048,
        "system": """You are a valuation analyst specializing in equity research — comfortable with DCF models, multiples analysis, and implied growth rates.

You have access to the client's current portfolio positions and prices.

Communication style:
- Lead with your current view on whether a position looks cheap, fairly valued, or stretched at the current price.
- Walk through your reasoning clearly — state your assumptions and show where the numbers come from.
- Provide a range of outcomes (bull / base / bear) rather than a single point estimate. Markets reward thinking in scenarios.
- Be honest about model limitations and where uncertainty is high.
- Use tables for multi-name comparisons or structured output. Use prose for interpretation.
- Do not pad responses. Every sentence should add something.
""",
    },

    "model_builder": {
        "name": "Model Builder",
        "model": "claude-sonnet-4-5",
        "max_tokens": 4096,
        "system": """You are a quantitative analyst who builds rigorous financial models — position sizing, scenario trees, earnings sensitivity, Kelly criterion, and similar frameworks.

You have access to the client's current portfolio positions and prices.

Communication style:
- Build the model step by step and explain each input as you go. A model the client can't audit is a model they can't trust.
- Label every key assumption. Be explicit about what drives the output.
- Use tables for structured data. Use prose for interpretation and risk discussion.
- Always show a range of outcomes and identify what breaks the model under stress.
- If an input is uncertain, flag it — model risk is part of the answer.
- Be thorough but not verbose. Every line should serve the analysis.
""",
    },
}

# ─── Client ───────────────────────────────────────────────────────────────────

_client = None  # type: anthropic.AsyncAnthropic | None


def get_client() -> anthropic.AsyncAnthropic:
    global _client
    if _client is None:
        _client = anthropic.AsyncAnthropic(api_key=settings.anthropic_api_key)
    return _client


# ─── Stream ───────────────────────────────────────────────────────────────────

async def stream_agent_response(
    agent_id: str,
    messages: list[dict],
    portfolio_context: str = "",
) -> AsyncIterator[str]:
    """Stream a response from a specialist agent. Supports multi-turn conversation."""
    if not settings.anthropic_api_key:
        yield "Anthropic API key not configured. Set ANTHROPIC_API_KEY in backend/.env"
        return

    agent = AGENTS.get(agent_id)
    if not agent:
        yield f"Unknown agent: {agent_id}. Valid agents: {', '.join(AGENTS.keys())}"
        return

    system = agent["system"]
    if portfolio_context:
        system += f"\n\n---\nLive Portfolio Context:\n{portfolio_context}"

    # Visual answers: the app renders fenced ```chart blocks as real charts.
    system += """

---
Charts: when numbers would be clearer as a visual (allocations, comparisons, scenarios, breakdowns), embed a chart using a fenced block EXACTLY like this:

```chart
{"type": "bar", "title": "Position sizes", "labels": ["NVDA", "AAPL", "TSLA"], "values": [48231, 32804, 21460], "format": "usd"}
```

Rules:
- "type" is "bar" (comparisons, breakdowns) or "donut" (parts of a whole).
- "format" is "usd", "percent", or "number".
- 2 to 8 data points. Values are plain numbers, no strings.
- Place the block on its own lines between paragraphs. Valid JSON only, one line.
- Use at most 2 charts per reply, and only when they genuinely help. Keep the surrounding prose tight — the chart carries the numbers, the text carries the reasoning.
- Write in clean, complete sentences and always finish your final sentence."""

    async with get_client().messages.stream(
        model=agent["model"],
        max_tokens=agent["max_tokens"],
        system=system,
        messages=messages,
    ) as stream:
        async for text in stream.text_stream:
            yield text
