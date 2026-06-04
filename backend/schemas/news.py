# backend/schemas/news.py
from pydantic import BaseModel


class NewsItemOut(BaseModel):
    id: int
    ticker: str
    headline: str
    source: str
    impact: str
    macro_vector: str
    ago: str
    affected_tickers: list[str] = []

    model_config = {"from_attributes": True}
