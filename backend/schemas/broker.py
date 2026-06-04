from pydantic import BaseModel


class BrokerOut(BaseModel):
    name: str
    accounts_label: str
    value: str          # formatted: "$184,320"

    model_config = {"from_attributes": True}
