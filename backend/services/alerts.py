# backend/services/alerts.py
"""
Alert evaluation engine. Called by the scheduler after every news refresh.
Checks all active AlertRules against live prices + signals + news and
writes TriggeredAlert rows when conditions are met.
"""
from __future__ import annotations

import logging
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from models import AlertRule, TriggeredAlert, Position, NewsItem
from services.alpha_vantage import get_batch_quotes
from services.signals import get_batch_signals

logger = logging.getLogger(__name__)

# Don't fire the same rule more than once per hour
_COOLDOWN_HOURS = 1


async def evaluate_rules(db: AsyncSession) -> int:
    """Evaluate all active rules. Returns number of alerts triggered."""
    rules_result = await db.execute(
        select(AlertRule).where(AlertRule.active == True)
    )
    rules = rules_result.scalars().all()
    if not rules:
        return 0

    # Gather unique tickers across all rules
    tickers = list({r.ticker for r in rules})
    quotes, signals = await _fetch_market_data(tickers)

    # Load recent news (last 2 hours) for news-based rules
    cutoff = datetime.now(timezone.utc) - timedelta(hours=2)
    news_result = await db.execute(
        select(NewsItem)
        .where(NewsItem.fetched_at >= cutoff, NewsItem.impact == "high")
    )
    recent_high_news = {item.ticker: item for item in news_result.scalars().all()}

    fired = 0
    for rule in rules:
        if await _on_cooldown(rule, db):
            continue

        triggered = await _evaluate_rule(rule, quotes, signals, recent_high_news)
        if triggered:
            db.add(triggered)
            fired += 1
            logger.info("Alert fired: user=%s rule=%s ticker=%s", rule.user_id, rule.id, rule.ticker)

    if fired:
        await db.commit()
    return fired


async def seed_news_alerts(db: AsyncSession) -> int:
    """
    Organic alert: for every user, check if any held ticker has high-impact
    news in the last 10 minutes that hasn't been alerted yet.
    """
    from models import Position
    cutoff = datetime.now(timezone.utc) - timedelta(minutes=10)
    news_result = await db.execute(
        select(NewsItem).where(NewsItem.fetched_at >= cutoff, NewsItem.impact == "high")
    )
    fresh_news = news_result.scalars().all()
    if not fresh_news:
        return 0

    pos_result = await db.execute(select(Position))
    positions = pos_result.scalars().all()

    # Map ticker → list of user_ids holding it
    ticker_to_users: dict[str, set[int]] = {}
    for p in positions:
        if p.user_id:
            ticker_to_users.setdefault(p.ticker, set()).add(p.user_id)

    fired = 0
    for item in fresh_news:
        user_ids = ticker_to_users.get(item.ticker, set())
        for uid in user_ids:
            # Avoid duplicate: check if we already alerted this user about this news item
            existing = await db.execute(
                select(TriggeredAlert).where(
                    TriggeredAlert.user_id == uid,
                    TriggeredAlert.ticker == item.ticker,
                    TriggeredAlert.title == f"⚡ High-impact news: {item.ticker}",
                    TriggeredAlert.triggered_at >= cutoff,
                )
            )
            if existing.scalar_one_or_none():
                continue

            db.add(TriggeredAlert(
                user_id=uid,
                ticker=item.ticker,
                title=f"⚡ High-impact news: {item.ticker}",
                message=f"{item.headline} ({item.source})",
                severity="critical",
            ))
            fired += 1

    if fired:
        await db.commit()
    return fired


async def evaluate_single_rule(rule: AlertRule, db: AsyncSession) -> TriggeredAlert | None:
    """
    Evaluate one rule right now (used on rule creation so alerts are instant
    when the condition already holds). Returns the fired alert, if any.
    """
    if not rule.active or await _on_cooldown(rule, db):
        return None

    quotes, signals = await _fetch_market_data([rule.ticker])

    cutoff = datetime.now(timezone.utc) - timedelta(hours=2)
    news_result = await db.execute(
        select(NewsItem).where(
            NewsItem.fetched_at >= cutoff,
            NewsItem.impact == "high",
            NewsItem.ticker == rule.ticker,
        )
    )
    recent = {item.ticker: item for item in news_result.scalars().all()}

    triggered = await _evaluate_rule(rule, quotes, signals, recent)
    if triggered:
        db.add(triggered)
        await db.commit()
        await db.refresh(triggered)
        logger.info("Alert fired on create: user=%s rule=%s ticker=%s", rule.user_id, rule.id, rule.ticker)
    return triggered


# ─── Internal ─────────────────────────────────────────────────────────────────

async def _fetch_market_data(tickers: list[str]):
    try:
        quotes = await get_batch_quotes(tickers)
    except Exception:
        quotes = {}
    try:
        signals = await get_batch_signals(tickers)
    except Exception:
        signals = {}
    return quotes, signals


async def _on_cooldown(rule: AlertRule, db: AsyncSession) -> bool:
    cutoff = datetime.now(timezone.utc) - timedelta(hours=_COOLDOWN_HOURS)
    existing = await db.execute(
        select(TriggeredAlert).where(
            TriggeredAlert.rule_id == rule.id,
            TriggeredAlert.triggered_at >= cutoff,
        )
    )
    return existing.scalar_one_or_none() is not None


async def _evaluate_rule(
    rule: AlertRule,
    quotes: dict,
    signals: dict,
    recent_news: dict,
) -> TriggeredAlert | None:
    price = quotes.get(rule.ticker, {}).get("price")
    day_change = quotes.get(rule.ticker, {}).get("day_change_pct", 0.0)
    signal = signals.get(rule.ticker, {}).get("signal", "hold")

    if rule.rule_type == "price_above" and rule.threshold and price:
        if price >= rule.threshold:
            return TriggeredAlert(
                user_id=rule.user_id, rule_id=rule.id, ticker=rule.ticker,
                title=f"📈 {rule.ticker} crossed above ${rule.threshold:,.2f}",
                message=f"{rule.ticker} is trading at ${price:,.2f} (+{day_change:.1f}% today). Your price-above alert threshold was ${rule.threshold:,.2f}.",
                severity="warning",
            )

    elif rule.rule_type == "price_below" and rule.threshold and price:
        if price <= rule.threshold:
            return TriggeredAlert(
                user_id=rule.user_id, rule_id=rule.id, ticker=rule.ticker,
                title=f"📉 {rule.ticker} fell below ${rule.threshold:,.2f}",
                message=f"{rule.ticker} is trading at ${price:,.2f} ({day_change:.1f}% today). Your price-below alert threshold was ${rule.threshold:,.2f}.",
                severity="critical",
            )

    elif rule.rule_type == "signal_change":
        if signal in ("sell", "strong-sell"):
            return TriggeredAlert(
                user_id=rule.user_id, rule_id=rule.id, ticker=rule.ticker,
                title=f"🔴 {rule.ticker} signal flipped to {signal.upper()}",
                message=f"The AI signal engine has changed {rule.ticker}'s signal to {signal.upper()}. Current price: ${price:,.2f} ({day_change:+.1f}% today).",
                severity="critical",
            )
        if signal in ("buy", "strong-buy"):
            return TriggeredAlert(
                user_id=rule.user_id, rule_id=rule.id, ticker=rule.ticker,
                title=f"🟢 {rule.ticker} signal flipped to {signal.upper()}",
                message=f"The AI signal engine has changed {rule.ticker}'s signal to {signal.upper()}. Current price: ${price:,.2f} ({day_change:+.1f}% today).",
                severity="info",
            )

    elif rule.rule_type == "high_news":
        item = recent_news.get(rule.ticker)
        if item:
            return TriggeredAlert(
                user_id=rule.user_id, rule_id=rule.id, ticker=rule.ticker,
                title=f"⚡ High-impact news: {rule.ticker}",
                message=f"{item.headline} ({item.source})",
                severity="critical",
            )

    return None
