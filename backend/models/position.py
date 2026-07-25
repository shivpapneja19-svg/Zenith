# backend/models/position.py
from typing import Optional
from sqlalchemy import String, ForeignKey, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class Position(Base):
    __tablename__ = "positions"
    __table_args__ = (
        UniqueConstraint("user_id", "ticker", name="uq_user_ticker"),
    )

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[Optional[int]] = mapped_column(ForeignKey("users.id"), nullable=True, index=True)
    # Which linked broker this holding synced from — null for manually-added
    # positions. Lets /portfolio/brokers report a real value per broker
    # instead of a placeholder.
    linked_broker_id: Mapped[Optional[int]] = mapped_column(ForeignKey("linked_brokers.id"), nullable=True, index=True)
    ticker: Mapped[str] = mapped_column(String(16))
    company: Mapped[str] = mapped_column(String(128))
    shares: Mapped[float] = mapped_column(default=0.0)
    value_usd: Mapped[Optional[float]] = mapped_column(nullable=True)
    avg_cost: Mapped[Optional[float]] = mapped_column(nullable=True)
    color: Mapped[str] = mapped_column(String(16), default="#4a9eff")
