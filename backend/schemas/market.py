# backend/schemas/market.py
from pydantic import BaseModel


class MetricOut(BaseModel):
    label: str
    value: str
    change: str
    direction: str   # "up" | "down" | "neutral"


class PriceOut(BaseModel):
    ticker: str
    price: float
    day_change_pct: float
