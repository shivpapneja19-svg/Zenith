# backend/services/alpha_vantage.py
# Stub — full implementation in Task 4
async def get_quote(ticker: str) -> dict:
    return {"price": 0.0, "day_change_pct": 0.0}

async def get_batch_quotes(tickers: list[str]) -> dict[str, dict]:
    return {t: {"price": 0.0, "day_change_pct": 0.0} for t in tickers}
