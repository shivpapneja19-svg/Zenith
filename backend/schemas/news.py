# backend/schemas/news.py
from pydantic import BaseModel, Field


class NewsItemOut(BaseModel):
    id: int
    ticker: str
    headline: str
    source: str
    impact: str
    macroVector: str = Field(validation_alias="macro_vector")
    ago: str
    affectedTickers: list[str] = Field(default=[], validation_alias="affected_tickers")

    model_config = {"from_attributes": True, "populate_by_name": True}
