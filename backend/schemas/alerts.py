# backend/schemas/alerts.py
from pydantic import BaseModel, Field


class AlertOut(BaseModel):
    id: int
    ticker: str
    headline: str
    source: str
    url: str = ""
    impact: str
    macroVector: str = Field(validation_alias="macro_vector")
    ago: str
    isHolding: bool = Field(validation_alias="is_holding")
    affectedTickers: list[str] = Field(default=[], validation_alias="affected_tickers")

    model_config = {"from_attributes": True, "populate_by_name": True}


class AlertCount(BaseModel):
    count: int
