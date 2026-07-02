import datetime as dt
from sqlalchemy import Date, Float, DateTime, String
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class PortfolioSnapshot(Base):
    __tablename__ = "portfolio_snapshots"

    id: Mapped[int] = mapped_column(primary_key=True)
    date: Mapped[str] = mapped_column(String(10), unique=True, index=True)  # ISO date string YYYY-MM-DD
    total_value: Mapped[float] = mapped_column(Float)
    day_change: Mapped[float] = mapped_column(Float, default=0.0)
    day_change_pct: Mapped[float] = mapped_column(Float, default=0.0)
    recorded_at: Mapped[str] = mapped_column(String(32), default=lambda: dt.datetime.now(dt.timezone.utc).isoformat())
