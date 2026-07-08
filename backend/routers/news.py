# backend/routers/news.py
from __future__ import annotations
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession
import anthropic

from config import settings
from database import get_db
from deps import get_current_user
from models import NewsItem, Position, User, WatchlistItem
from schemas.news import NewsItemOut

router = APIRouter(tags=["news"])


async def _user_tickers(user_id: int, db: AsyncSession) -> set[str]:
    """Everything this user cares about: holdings + watchlist."""
    pos = await db.execute(select(Position.ticker).where(Position.user_id == user_id))
    wl = await db.execute(select(WatchlistItem.ticker).where(WatchlistItem.user_id == user_id))
    return {t for (t,) in pos.all()} | {t for (t,) in wl.all()}


def _ago(dt: datetime) -> str:
    diff = datetime.now(timezone.utc) - (dt if dt.tzinfo else dt.replace(tzinfo=timezone.utc))
    minutes = int(diff.total_seconds() / 60)
    if minutes < 60:
        return f"{minutes} min ago"
    hours = minutes // 60
    return f"{hours} hr ago"


def _build_item(item: NewsItem, user_tickers: set[str] | None = None) -> NewsItemOut:
    # Real AI-classified affected tickers from ingestion (comma-separated)
    affected = [t for t in (item.affected_tickers or "").split(",") if t]
    tickers_here = {item.ticker, *affected}
    relevant = bool(user_tickers and (tickers_here & user_tickers))

    # High impact is a claim about YOUR portfolio: only keep it when the
    # story touches a stock the user holds or watches.
    impact = item.impact
    if impact == "high" and not relevant:
        impact = "medium"

    return NewsItemOut(
        id=item.id,
        ticker=item.ticker,
        headline=item.headline,
        source=item.source,
        url=item.url or "",
        impact=impact,
        macro_vector=item.macro_vector,
        ago=_ago(item.fetched_at),
        affected_tickers=affected,
        relevant=relevant,
    )


@router.get("/news", response_model=list[NewsItemOut])
async def get_news(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = 20,
):
    tickers = await _user_tickers(current_user.id, db)
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(limit * 3)
    )
    items = [_build_item(i, tickers) for i in result.scalars().all()]
    # Your stocks first, then the general tape; recency preserved within groups
    items.sort(key=lambda x: (not x.relevant,))
    return items[:limit]


@router.get("/news/{item_id}", response_model=NewsItemOut)
async def get_news_item(item_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(NewsItem).where(NewsItem.id == item_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="News item not found")
    return _build_item(item)


@router.get("/news/{item_id}/analyze")
async def analyze_news(item_id: int, db: AsyncSession = Depends(get_db)):
    """Stream a Claude analysis of how this news affects the user's portfolio."""
    # Fetch the article
    result = await db.execute(select(NewsItem).where(NewsItem.id == item_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="News item not found")

    # Fetch portfolio positions
    pos_result = await db.execute(select(Position))
    positions = pos_result.scalars().all()
    portfolio_str = ", ".join(
        f"{p.ticker} ({p.company}, {p.shares} shares)" for p in positions
    )

    affected = AFFECTED_MAP.get(item.macro_vector, [])
    affected_str = ", ".join(affected) if affected else "none in particular"

    prompt = f"""Headline: "{item.headline}" ({item.source})
Macro classification: {item.macro_vector}, {item.impact} impact
Client portfolio: {portfolio_str}
Positions most directly in scope: {affected_str}

Provide a concise portfolio impact assessment."""

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)

    def stream_gen():
        with client.messages.stream(
            model="claude-haiku-4-5-20251001",
            max_tokens=320,
            messages=[{"role": "user", "content": prompt}],
            system=(
                "You are a senior equity analyst reviewing how a news development affects a client's specific portfolio. "
                "Write 3-4 sentences. Lead with the key implication for their holdings — name the specific tickers affected and explain the directional pressure and why. "
                "If the news is not material to their positions, say so plainly and briefly. "
                "Be direct and professional. No hedging for its own sake, no filler phrases, no sign-offs."
            ),
        ) as stream:
            for text in stream.text_stream:
                yield text

    return StreamingResponse(stream_gen(), media_type="text/plain")
