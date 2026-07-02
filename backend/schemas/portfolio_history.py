from pydantic import BaseModel


class SnapshotOut(BaseModel):
    date: str
    value: float
    day_change: float
    day_change_pct: float
