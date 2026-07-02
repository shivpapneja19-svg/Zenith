# backend/models/linked_broker.py
from datetime import datetime
from typing import Optional
from sqlalchemy import String, DateTime, ForeignKey, func
from sqlalchemy.orm import Mapped, mapped_column, relationship
from database import Base


class LinkedBroker(Base):
    __tablename__ = "linked_brokers"

    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    institution_id: Mapped[str] = mapped_column(String(64))
    institution_name: Mapped[str] = mapped_column(String(128))
    # Plaid access token stored AES-256 encrypted — never plaintext
    access_token_enc: Mapped[str] = mapped_column(String(512))
    item_id: Mapped[str] = mapped_column(String(128), unique=True)
    last_synced_at: Mapped[Optional[datetime]] = mapped_column(DateTime(timezone=True), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), server_default=func.now())

    user: Mapped["User"] = relationship()
