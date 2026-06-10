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


class SectorOut(BaseModel):
    name: str
    percentage: float
    color: str


class MarketRegimeOut(BaseModel):
    trend: str          # "trending" | "mean-reverting" | "choppy"
    volatility: str     # "low" | "moderate" | "high"
    sentiment: str      # "risk-on" | "risk-off" | "neutral"
    active_strategies: list[str]
    suppressed_strategies: list[str]
    detected_at: str


class MacroContextOut(BaseModel):
    summary: str
    dominant_vector: str   # "hawkish" | "dovish" | "risk-on" | "risk-off" | "neutral"
    sources: list[str]
    injected_at: str
    portfolio_impact: str


class ExecutionWindowOut(BaseModel):
    recommended: str
    liquidity_score: int
    projected_slippage: str
    venue_advice: str
