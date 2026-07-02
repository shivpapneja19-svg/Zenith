# backend/models/news.py
from datetime import datetime, timezone
from sqlalchemy import String, DateTime, UniqueConstraint, Text
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class NewsItem(Base):
    __tablename__ = "news_items"
    __table_args__ = (UniqueConstraint("ticker", "url", name="uq_news_ticker_url"),)

    id: Mapped[int] = mapped_column(primary_key=True)
    ticker: Mapped[str] = mapped_column(String(16), index=True)
    headline: Mapped[str] = mapped_column(String(512))
    source: Mapped[str] = mapped_column(String(128))
    impact: Mapped[str] = mapped_column(String(16), default="low")
    macro_vector: Mapped[str] = mapped_column(String(16), default="neutral")
    fetched_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=lambda: datetime.now(timezone.utc))
    url: Mapped[str] = mapped_column(String(512), default="")
    affected_tickers: Mapped[str] = mapped_column(Text, default="")
