# backend/routers/agents.py
from fastapi import APIRouter, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models import Position
from services.alpha_vantage import get_batch_quotes
from services.claude_agent import stream_agent_response

router = APIRouter(tags=["agents"])


class ChatRequest(BaseModel):
    message: str


@router.post("/agents/chat")
async def chat(req: ChatRequest, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(Position))
    positions = result.scalars().all()
    tickers = [p.ticker for p in positions]
    quotes = await get_batch_quotes(tickers)

    lines = [
        f"{p.ticker} ({p.company}): {p.shares} shares @ ${quotes.get(p.ticker, {}).get('price', 0):.2f}, "
        f"day change {quotes.get(p.ticker, {}).get('day_change_pct', 0):+.2f}%"
        for p in positions
    ]
    portfolio_context = "\n".join(lines)

    async def generate():
        async for chunk in stream_agent_response(req.message, portfolio_context):
            yield chunk

    return StreamingResponse(generate(), media_type="text/plain")
