# backend/routers/agents.py
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position
from services.alpha_vantage import get_batch_quotes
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
    """Return available agents and their metadata."""
    return [
        {"id": agent_id, "name": meta["name"], "model": meta["model"]}
        for agent_id, meta in AGENTS.items()
    ]


@router.post("/agents/chat")
async def chat(req: ChatRequest, db: AsyncSession = Depends(get_db)):
    # Build live portfolio context
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)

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
        lines.append(
            f"{p.ticker} ({p.company}): {p.shares} shares @ ${price:.2f} "
            f"| value ${value:,.0f} ({allocation:.1f}%) "
            f"| day {day_change:+.2f}%"
        )

    portfolio_context = "\n".join(lines) if lines else "No positions in portfolio."

    # Convert pydantic messages to dicts for Anthropic SDK
    messages = [{"role": m.role, "content": m.content} for m in req.messages]

    async def generate():
        async for chunk in stream_agent_response(req.agent_id, messages, portfolio_context):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")
