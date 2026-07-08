# backend/routers/insights.py
"""
Portfolio Insights: rule-based intelligence computed from live holdings.
The kind of proactive observations Monarch/Origin surface for budgets,
applied to a brokerage portfolio. No AI tokens spent — pure analysis.
"""
from __future__ import annotations

from typing import Optional

from fastapi import APIRouter, Depends
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from deps import require_paid_user
from models import Position, User
from services.alpha_vantage import get_batch_quotes

router = APIRouter(tags=["insights"])


class Insight(BaseModel):
    kind: str          # concentration | mover | diversification | cost_basis | quality
    severity: str      # info | warning | positive
    title: str
    detail: str
    ticker: Optional[str] = None


@router.get("/portfolio/insights", response_model=list[Insight])
async def portfolio_insights(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(require_paid_user),
):
    result = await db.execute(
        select(Position).where(Position.user_id == current_user.id)
    )
    positions = result.scalars().all()
    if not positions:
        return []

    tickers = [p.ticker for p in positions]
    try:
        quotes = await get_batch_quotes(tickers)
    except Exception:
        quotes = {}

    values = {
        p.ticker: (p.shares or 0) * quotes.get(p.ticker, {}).get("price", 0.0)
        for p in positions
    }
    total = sum(values.values()) or 1.0
    insights: list[Insight] = []

    # 1) Concentration risk
    top_ticker, top_value = max(values.items(), key=lambda kv: kv[1])
    top_pct = top_value / total * 100
    if top_pct >= 40:
        insights.append(Insight(
            kind="concentration", severity="warning", ticker=top_ticker,
            title=f"{top_ticker} is {top_pct:.0f}% of your portfolio",
            detail=f"A single position above 40% means one earnings report moves your whole net worth. Consider whether this concentration is intentional.",
        ))
    elif top_pct >= 25:
        insights.append(Insight(
            kind="concentration", severity="info", ticker=top_ticker,
            title=f"{top_ticker} is your largest position at {top_pct:.0f}%",
            detail="Within normal range, but worth watching as it grows.",
        ))

    # 2) Today's biggest mover (dollar impact, not just percent)
    movers = [
        (t, quotes.get(t, {}).get("day_change_pct", 0.0),
         values[t] * quotes.get(t, {}).get("day_change_pct", 0.0) / 100)
        for t in tickers
    ]
    big = max(movers, key=lambda m: abs(m[2]), default=None)
    if big and abs(big[2]) > total * 0.003:
        t, pct, dollars = big
        direction = "added" if dollars > 0 else "cost"
        insights.append(Insight(
            kind="mover", severity="positive" if dollars > 0 else "warning", ticker=t,
            title=f"{t} {direction} you ${abs(dollars):,.0f} today",
            detail=f"{t} moved {pct:+.1f}% — the biggest dollar impact in your portfolio today.",
        ))

    # 3) Diversification
    n = len(positions)
    if n <= 3:
        insights.append(Insight(
            kind="diversification", severity="warning",
            title=f"Only {n} holdings",
            detail="Portfolios under 5 positions swing hard on single-stock news. An index ETF core (SPY, VOO) smooths the ride.",
        ))
    elif n >= 5:
        # Effective diversification via Herfindahl index
        hhi = sum((v / total) ** 2 for v in values.values())
        eff = 1 / hhi if hhi else n
        if eff < n * 0.5:
            insights.append(Insight(
                kind="diversification", severity="info",
                title=f"{n} holdings, but concentrated like {eff:.0f}",
                detail="Your smaller positions barely move the needle — the top few dominate your risk.",
            ))

    # 4) Unrealized P&L vs cost basis, when Plaid gave us cost data
    gains = []
    for p in positions:
        price = quotes.get(p.ticker, {}).get("price")
        if p.avg_cost and price and p.shares:
            gains.append((p.ticker, (price - p.avg_cost) / p.avg_cost * 100))
    if gains:
        best = max(gains, key=lambda g: g[1])
        worst = min(gains, key=lambda g: g[1])
        if best[1] > 20:
            insights.append(Insight(
                kind="cost_basis", severity="positive", ticker=best[0],
                title=f"{best[0]} is up {best[1]:.0f}% on your cost basis",
                detail="Your best performer since purchase.",
            ))
        if worst[1] < -15:
            insights.append(Insight(
                kind="cost_basis", severity="warning", ticker=worst[0],
                title=f"{worst[0]} is down {abs(worst[1]):.0f}% from your cost",
                detail="If your thesis has changed, tax-loss harvesting may have value here.",
            ))

    return insights[:4]
