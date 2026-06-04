from pydantic import BaseModel


class PositionOut(BaseModel):
    ticker: str
    company: str
    shares: int
    value: str          # formatted: "$101,496"
    allocation: float   # 0–100
    day_change: float
    color: str

    model_config = {"from_attributes": True}
