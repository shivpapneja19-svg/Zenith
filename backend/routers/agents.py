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
    messages = [{"role": m.role, "content": m.content} for m in req.messages]

    async def generate():
        async for chunk in stream_agent_response(req.agent_id, messages, portfolio_context):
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

    # Grab the 5 highest-impact news items from the last 24h
    news_result = await db.execute(
        select(NewsItem)
        .where(NewsItem.impact.in_(["high", "medium"]))
        .order_by(desc(NewsItem.fetched_at))
        .limit(5)
    )
    news_items = news_result.scalars().all()
    news_context = "\n".join(
        f"- [{item.impact.upper()}] {item.headline} ({item.source}, {item.macro_vector})"
        for item in news_items
    ) or "No significant news in the last 24 hours."

    prompt = f"""Generate a morning briefing for this portfolio.

Portfolio:
{portfolio_context}

Top market developments:
{news_context}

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
