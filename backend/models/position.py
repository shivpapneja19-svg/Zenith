# backend/models/position.py
from sqlalchemy import String, Float, Integer
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class Position(Base):
    __tablename__ = "positions"

    id: Mapped[int] = mapped_column(primary_key=True)
    ticker: Mapped[str] = mapped_column(String(16), unique=True, index=True)
    company: Mapped[str] = mapped_column(String(128))
    shares: Mapped[int] = mapped_column(Integer)
    color: Mapped[str] = mapped_column(String(16), default="#4a9eff")
