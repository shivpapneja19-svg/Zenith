# backend/schemas/news.py
from typing import Any
from pydantic import BaseModel, Field, field_validator


class NewsItemOut(BaseModel):
    id: int
    ticker: str
    headline: str
    source: str
    url: str = ""
    impact: str
    macroVector: str = Field(validation_alias="macro_vector")
    ago: str
    affectedTickers: list[str] = Field(default=[], validation_alias="affected_tickers")
    relevant: bool = False

    @field_validator("affectedTickers", mode="before")
    @classmethod
    def parse_affected_tickers(cls, v: Any) -> list[str]:
        """Accept both a list and a comma-separated string (DB storage format)."""
        if isinstance(v, list):
            return v
        if isinstance(v, str):
            return [t.strip() for t in v.split(",") if t.strip()]
        return []

    model_config = {"from_attributes": True, "populate_by_name": True}
