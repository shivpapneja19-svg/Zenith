from datetime import datetime, timezone, timedelta

from fastapi import APIRouter, Depends, Query
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from database import get_db
from models.portfolio_snapshot import PortfolioSnapshot
from schemas.portfolio_history import SnapshotOut

router = APIRouter(tags=["portfolio"])

PERIOD_DAYS = {
    "1mo": 30,
    "3mo": 90,
    "6mo": 180,
    "1y": 365,
}


@router.get("/portfolio/history", response_model=list[SnapshotOut])
async def get_portfolio_history(
    period: str = Query(default="3mo", pattern="^(1mo|3mo|6mo|1y)$"),
    db: AsyncSession = Depends(get_db),
):
    days = PERIOD_DAYS.get(period, 90)
    cutoff = datetime.now(timezone.utc).date() - timedelta(days=days)

    result = await db.execute(
        select(PortfolioSnapshot)
        .where(PortfolioSnapshot.date >= cutoff)
        .order_by(PortfolioSnapshot.date.asc())
    )
    snapshots = result.scalars().all()

    return [
        SnapshotOut(
            date=str(snap.date),
            value=snap.total_value,
            day_change=snap.day_change,
            day_change_pct=snap.day_change_pct,
        )
        for snap in snapshots
    ]
