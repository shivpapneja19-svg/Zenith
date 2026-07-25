# backend/schemas/position.py
from pydantic import BaseModel, Field


class SignalFactor(BaseModel):
    name: str
    fired: bool
    reliability: int


class PositionOut(BaseModel):
    ticker: str
    company: str
    shares: float
    value: str
    allocation: float
    dayChange: float = Field(validation_alias="day_change")
    color: str
    # Signal fields — populated when XSE backend is ready, defaults for now
    signal: str = "hold"
    signalStrength: int = 50
    signalNarrative: str = "Signal analysis pending. Connect API keys to enable live signals."
    signalFactors: list[SignalFactor] = []
    confidenceInterval: list[float] = [0.0, 0.0]
    crowdScore: int = 50
    crowdLabel: str = "moderate"

    model_config = {"from_attributes": True, "populate_by_name": True}
