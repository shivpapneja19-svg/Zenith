# backend/routers/agents.py
from fastapi import APIRouter, Depends, Request
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user, require_paid_user
from limiter import limiter
from models import Position, NewsItem, User
from services.alpha_vantage import get_batch_quotes
from services.signals import get_batch_signals
from services.claude_agent import stream_agent_response, AGENTS
from routers.news import _user_tickers, _ago
from routers.market import get_regime, get_macro

router = APIRouter(tags=["agents"])


class Message(BaseModel):
    role: str   # "user" | "assistant"
    content: str


class ChatRequest(BaseModel):
    agent_id: str = "analyst"
    messages: list[Message]


@router.get("/agents")
async def list_agents():
    return [
        {"id": agent_id, "name": meta["name"], "model": meta["model"]}
        for agent_id, meta in AGENTS.items()
    ]


@router.post("/agents/chat")
@limiter.limit("30/minute")
async def chat(
    request: Request,
    req: ChatRequest,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_paid_user),
):
    portfolio_context = await _build_portfolio_context(current_user.id, db)
    market_context = await _build_market_context(current_user.id, db)
    messages = [{"role": m.role, "content": m.content} for m in req.messages]

    async def generate():
        async for chunk in stream_agent_response(
            req.agent_id, messages, portfolio_context + "\n\n" + market_context
        ):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


@router.get("/agents/briefing")
@limiter.limit("10/minute")
async def morning_briefing(
    request: Request,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_paid_user),
):
    """
    Stream a proactive morning briefing: portfolio performance + top news impact + one action item.
    This is what makes Zenith feel alive — users open the app and get an instant, personalised read.
    """
    portfolio_context = await _build_portfolio_context(current_user.id, db)
    market_context = await _build_market_context(current_user.id, db)

    prompt = f"""Generate a morning briefing for this portfolio.

Portfolio:
{portfolio_context}

{market_context}

Briefing format (follow exactly, no headers, no bullet points — flowing prose):
1. One sentence on overall portfolio posture today (up/down, key driver).
2. One or two sentences on the most relevant news development and which specific holdings are affected and how.
3. One concrete action item or thing to watch — specific ticker, specific reason, specific threshold if applicable.

Keep the entire briefing under 100 words. Be direct. No preamble."""

    async def generate():
        async for chunk in stream_agent_response(
            "analyst",
            [{"role": "user", "content": prompt}],
            "",  # context already embedded in prompt
        ):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")


# ─── Internal ─────────────────────────────────────────────────────────────────

async def _build_portfolio_context(user_id: int, db: AsyncSession) -> str:
    result = await db.execute(
        select(Position).where(Position.user_id == user_id)
    )
    positions = result.scalars().all()

    if not positions:
        return "No positions in portfolio."

    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)
    signals = await get_batch_signals(tickers)

    total = sum(
        p.shares * quotes.get(p.ticker, {}).get("price", 0.0)
        for p in positions
    )

    lines = []
    for p in positions:
        price = quotes.get(p.ticker, {}).get("price", 0.0)
        day_change = quotes.get(p.ticker, {}).get("day_change_pct", 0.0)
        value = p.shares * price
        allocation = (value / total * 100) if total else 0.0
        sig = signals.get(p.ticker, {})
        sig_label = str(sig.get("signal", "hold")).upper()
        sig_why = sig.get("signalNarrative", "")
        lines.append(
            f"{p.ticker} ({p.company}): {p.shares} shares @ ${price:.2f} "
            f"| value ${value:,.0f} ({allocation:.1f}%) "
            f"| day {day_change:+.2f}% "
            f"| Zenith signal: {sig_label} — {sig_why}"
        )

    return (
        "Each holding includes Zenith's quantitative signal — the exact badge "
        "the user sees next to that stock in the app (RSI, 20-day momentum, "
        "50-SMA, volume). Reference it when discussing a holding.\n" + "\n".join(lines)
    )


async def _build_market_context(user_id: int, db: AsyncSession) -> str:
    """
    Same market regime, macro synthesis, and relevance-ranked news the user
    sees on the Markets and News pages — every agent gets this, not just the
    morning briefing, so the AI desk never contradicts what's on screen.
    """
    tickers = await _user_tickers(user_id, db)

    news_result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(30)
    )
    all_news = news_result.scalars().all()

    def _is_relevant(item: NewsItem) -> bool:
        affected = {t for t in (item.affected_tickers or "").split(",") if t}
        return bool(tickers & ({item.ticker} | affected))

    # Same priority as the "For you" tab: relevant first, then other high-impact.
    relevant = [i for i in all_news if _is_relevant(i)][:6]
    other_high_impact = [i for i in all_news if i.impact == "high" and i not in relevant][:3]
    news_items = relevant + other_high_impact

    news_lines = "\n".join(
        f"- [{item.impact.upper()}{' · HELD/WATCHED' if _is_relevant(item) else ''}] "
        f"{item.headline} ({item.source}, {_ago(item.fetched_at)})"
        for item in news_items
    ) or "No significant news in the last 24 hours."

    regime = await get_regime(db)
    macro = await get_macro(db)

    return (
        "Market regime and macro context — the same read shown on the Markets page, "
        "reference it directly rather than describing 'the market' in the abstract:\n"
        f"Regime: {regime.trend}, {regime.volatility} volatility, {regime.sentiment} sentiment "
        f"(active setups: {', '.join(regime.active_strategies)}; suppressed: {', '.join(regime.suppressed_strategies)}).\n"
        f"Macro: {macro.summary} — dominant vector {macro.dominant_vector}. {macro.portfolio_impact}\n\n"
        "Recent news — the same feed shown on the News page. HELD/WATCHED means it touches "
        "a ticker this client actually holds or watches:\n" + news_lines
    )
