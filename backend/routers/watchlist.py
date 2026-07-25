# backend/routers/watchlist.py
from __future__ import annotations

import re
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from pydantic import BaseModel
from sqlalchemy import select, func
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import get_current_user
from models import User, WatchlistItem
from services.alpha_vantage import get_batch_quotes

router = APIRouter(prefix="/watchlist", tags=["watchlist"])

_MAX_TICKERS = 20

# ASCII-only ticker shape covering plain equities (AAPL), share classes
# (BRK.B), crypto pairs (BTC-USD), and index/FX symbols (^VIX, DX-Y.NYB).
# str.isalnum() is NOT enough here: it's unicode-aware and happily accepts
# fullwidth Latin, superscript digits, and Roman numerals — none of which
# are the ticker they look like, so they never resolve a real quote and sit
# as permanently-dead watchlist rows.
TICKER_RE = re.compile(r"^\^?[A-Z0-9]{1,10}(?:[.\-][A-Z0-9]{1,6}){0,2}$")


def is_valid_ticker(raw: str) -> bool:
    return bool(TICKER_RE.match(raw)) and len(raw) <= 12


class WatchlistAdd(BaseModel):
    ticker: str


class WatchlistQuote(BaseModel):
    ticker: str
    price: Optional[float] = None
    day_change_pct: Optional[float] = None
    added_at: Optional[datetime] = None


@router.get("", response_model=list[WatchlistQuote])
async def get_watchlist(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(WatchlistItem)
        .where(WatchlistItem.user_id == current_user.id)
        .order_by(WatchlistItem.created_at)
    )
    items = result.scalars().all()
    if not items:
        return []

    tickers = [i.ticker for i in items]
    try:
        quotes = await get_batch_quotes(tickers)
    except Exception:
        quotes = {}

    return [
        WatchlistQuote(
            ticker=i.ticker,
            price=quotes.get(i.ticker, {}).get("price"),
            day_change_pct=quotes.get(i.ticker, {}).get("day_change_pct"),
            added_at=i.created_at,
        )
        for i in items
    ]


@router.post("", response_model=WatchlistQuote, status_code=201)
async def add_ticker(
    body: WatchlistAdd,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    ticker = body.ticker.strip().upper()
    if not is_valid_ticker(ticker):
        raise HTTPException(status_code=400, detail="Invalid ticker symbol")

    count = await db.scalar(
        select(func.count()).select_from(WatchlistItem).where(WatchlistItem.user_id == current_user.id)
    )
    if count is not None and count >= _MAX_TICKERS:
        raise HTTPException(status_code=400, detail=f"Watchlist is limited to {_MAX_TICKERS} tickers")

    existing = await db.execute(
        select(WatchlistItem).where(
            WatchlistItem.user_id == current_user.id, WatchlistItem.ticker == ticker
        )
    )
    if existing.scalar_one_or_none():
        raise HTTPException(status_code=400, detail=f"{ticker} is already on your watchlist")

    item = WatchlistItem(user_id=current_user.id, ticker=ticker)
    db.add(item)
    await db.commit()
    await db.refresh(item)

    try:
        quotes = await get_batch_quotes([ticker])
    except Exception:
        quotes = {}
    return WatchlistQuote(
        ticker=ticker,
        price=quotes.get(ticker, {}).get("price"),
        day_change_pct=quotes.get(ticker, {}).get("day_change_pct"),
        added_at=item.created_at,
    )


@router.delete("/{ticker}", status_code=204)
async def remove_ticker(
    ticker: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    result = await db.execute(
        select(WatchlistItem).where(
            WatchlistItem.user_id == current_user.id,
            WatchlistItem.ticker == ticker.strip().upper(),
        )
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Ticker not on watchlist")
    await db.delete(item)
    await db.commit()
