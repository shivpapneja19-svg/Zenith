# backend/routers/news.py
from __future__ import annotations
from datetime import datetime, timezone
from fastapi import APIRouter, Depends, HTTPException, Request
from fastapi.responses import StreamingResponse
from sqlalchemy import select, desc
from sqlalchemy.ext.asyncio import AsyncSession
import anthropic

from config import settings
from database import get_db
from deps import get_current_user
from limiter import limiter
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


def _build_item(
    item: NewsItem,
    user_tickers: set[str] | None = None,
    extra_affected: set[str] | None = None,
) -> NewsItemOut:
    # Real AI-classified affected tickers from ingestion (comma-separated),
    # plus any tickers merged in from duplicate ingestions of this same
    # article under a different primary ticker (see get_news dedup).
    affected = {t for t in (item.affected_tickers or "").split(",") if t}
    affected |= extra_affected or set()
    affected.discard(item.ticker)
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
        affected_tickers=sorted(affected),
        relevant=relevant,
    )


@router.get("/news", response_model=list[NewsItemOut])
async def get_news(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
    limit: int = 20,
):
    tickers = await _user_tickers(current_user.id, db)
    # Pull a larger pool than requested: the same article gets ingested once
    # per ticker it's relevant to (see uq_news_ticker_url), so a story that
    # touches two of the user's holdings exists as two identical-looking
    # rows. Dedup by URL before truncating to `limit` distinct stories,
    # merging each duplicate's ticker into the kept row's affected list so
    # relevance still reflects every holding the story actually touches.
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(limit * 3)
    )
    rows = result.scalars().all()

    by_url: dict[str, list[NewsItem]] = {}
    order: list[str] = []
    for row in rows:
        key = row.url or f"id-{row.id}"
        if key not in by_url:
            by_url[key] = []
            order.append(key)
        by_url[key].append(row)

    out = []
    for key in order[:limit]:
        dupes = by_url[key]
        primary = dupes[0]
        extra = set()
        for d in dupes:
            extra.add(d.ticker)
            extra.update(t for t in (d.affected_tickers or "").split(",") if t)
        out.append(_build_item(primary, tickers, extra_affected=extra))

    # Pure recency: "All markets" shows the latest. The frontend filters
    # "For you" (relevant) and "High impact" from this list.
    return out


@router.get("/news/{item_id}", response_model=NewsItemOut)
async def get_news_item(item_id: int, db: AsyncSession = Depends(get_db)):
    result = await db.execute(select(NewsItem).where(NewsItem.id == item_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="News item not found")
    return _build_item(item)


@router.get("/news/{item_id}/analyze")
@limiter.limit("20/minute")
async def analyze_news(
    request: Request,
    item_id: int,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Stream a Claude analysis of how this news affects the user's portfolio."""
    # Fetch the article
    result = await db.execute(select(NewsItem).where(NewsItem.id == item_id))
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="News item not found")

    # This user's holdings only
    pos_result = await db.execute(select(Position).where(Position.user_id == current_user.id))
    positions = pos_result.scalars().all()
    portfolio_str = ", ".join(
        f"{p.ticker} ({p.company}, {p.shares} shares)" for p in positions
    ) or "no linked holdings"

    # Real AI-classified affected tickers from ingestion + the article's own ticker
    affected = [t for t in (item.affected_tickers or "").split(",") if t]
    all_tickers = [item.ticker, *affected]
    affected_str = ", ".join(dict.fromkeys(t for t in all_tickers if t)) or "none in particular"

    prompt = f"""Headline: "{item.headline}" ({item.source})
Macro classification: {item.macro_vector}, {item.impact} impact
Client portfolio: {portfolio_str}
Positions most directly in scope: {affected_str}

Provide a concise portfolio impact assessment."""

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)

    def stream_gen():
        with client.messages.stream(
            model="claude-haiku-4-5-20251001",
            max_tokens=500,
            messages=[{"role": "user", "content": prompt}],
            system=(
                "You are a senior equity analyst reviewing how a news development affects a client's specific portfolio. "
                "Write 3-4 complete sentences and always finish your final sentence. Lead with the key implication for their holdings — name the specific tickers affected and explain the directional pressure and why. "
                "If the news is not material to their positions, say so plainly and briefly. "
                "Be direct and professional. No hedging for its own sake, no filler phrases, no sign-offs."
            ),
        ) as stream:
            for text in stream.text_stream:
                yield text

    return StreamingResponse(stream_gen(), media_type="text/plain")


@router.get("/news/ticker/{ticker}", response_model=list[NewsItemOut])
async def news_for_ticker(ticker: str, db: AsyncSession = Depends(get_db), limit: int = 5):
    """Recent news mentioning a specific ticker (by primary ticker or affected list)."""
    t = ticker.strip().upper()
    result = await db.execute(
        select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(120)
    )
    items = result.scalars().all()
    matched = [
        i for i in items
        if i.ticker == t or t in (i.affected_tickers or "").split(",")
    ]
    return [_build_item(i, {t}) for i in matched[:limit]]


@router.get("/stock/{ticker}/take")
@limiter.limit("20/minute")
async def stock_take(
    request: Request,
    ticker: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user),
):
    """Stream a short AI take on a specific stock: what it is and what to watch."""
    t = ticker.strip().upper()

    # Pull any recent headlines about it for context
    result = await db.execute(select(NewsItem).order_by(desc(NewsItem.fetched_at)).limit(120))
    items = result.scalars().all()
    heads = [i.headline for i in items if i.ticker == t or t in (i.affected_tickers or "").split(",")][:4]
    heads_str = "; ".join(heads) if heads else "no notable recent headlines"

    # Same live data the rest of the app shows — take must match the badge
    from services.alpha_vantage import get_quote
    from services.signals import get_signal
    from routers.market import get_macro
    try:
        quote = await get_quote(t)
        sig = await get_signal(t)
    except Exception:
        quote, sig = {}, {}
    try:
        macro = await get_macro(db)
        macro_str = f"{macro.dominant_vector} — {macro.summary} ({macro.portfolio_impact})"
    except Exception:
        macro_str = "unavailable"
    price_str = (
        f"${quote['price']:,.2f} ({quote.get('day_change_pct', 0):+.2f}% today)"
        if quote.get("price") else "price unavailable"
    )
    sig_str = f"{str(sig.get('signal', 'hold')).upper()} — {sig.get('signalNarrative', '')}"

    prompt = f"""Stock: {t}
Price: {price_str}
Zenith signal (the badge the user sees in the app, short-term technical): {sig_str}
Recent headlines Zenith has ingested for this ticker: {heads_str}
Current macro regime (from recent market-wide news): {macro_str}

Give a brief, useful read on this stock right now. Draw on what you know about this company and its industry beyond just the headlines above — but flag plainly if you're relying on knowledge that could be stale rather than current news. Weigh the macro regime seriously: broad market/rate/risk conditions usually matter more to the read than a single technical indicator, so let macro override the technical signal when they conflict, and say so. Your read doesn't need to agree with the Zenith signal above — reference it, and if your view differs, say why (e.g. technicals vs fundamentals vs macro)."""

    client = anthropic.Anthropic(api_key=settings.anthropic_api_key)

    def gen():
        with client.messages.stream(
            model="claude-haiku-4-5-20251001",
            max_tokens=400,
            messages=[{"role": "user", "content": prompt}],
            system=(
                "You are an equity analyst giving a retail investor a quick, plain-English read on a single stock. "
                "Write 3-4 complete sentences and always finish your final sentence: lead with whatever matters most right "
                "now — often the macro backdrop rather than the stock's own technicals — then the one thing to watch. "
                "You may draw on general knowledge of the company, its sector, and known structural dynamics (e.g. major "
                "partnerships, financing arrangements, competitive dynamics) even if not in the ingested headlines, but say "
                "plainly when something might be stale rather than presenting it as breaking news. "
                "Direct and professional, no rambling filler or sign-off — but if the read rests on real uncertainty "
                "(thin data, a single indicator, a call that could go either way), say so plainly in a clause rather than "
                "hiding it behind confident-sounding language. This is informational commentary, not a recommendation to "
                "buy or sell — don't editorialize about that, just let the analysis itself read as analysis, not as instruction."
            ),
        ) as stream:
            for text in stream.text_stream:
                yield text

    return StreamingResponse(gen(), media_type="text/plain")
