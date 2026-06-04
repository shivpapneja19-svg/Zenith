# backend/models/broker.py
from sqlalchemy import String
from sqlalchemy.orm import Mapped, mapped_column
from database import Base


class Broker(Base):
    __tablename__ = "brokers"

    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(64), unique=True)
    accounts_label: Mapped[str] = mapped_column(String(64))
    value_usd: Mapped[float] = mapped_column(default=0.0)
