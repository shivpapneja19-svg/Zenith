# backend/seed.py
"""Run once to populate DB with initial positions and brokers."""
import asyncio
from database import init_db, AsyncSessionLocal
from models import Position, Broker


POSITIONS = [
    Position(ticker="NVDA",  company="NVIDIA Corp",    shares=24,  color="#4a9eff"),
    Position(ticker="AAPL",  company="Apple Inc",       shares=118, color="#00d4aa"),
    Position(ticker="MSFT",  company="Microsoft Corp",  shares=85,  color="#a78bfa"),
    Position(ticker="TSLA",  company="Tesla Inc",       shares=65,  color="#f59e0b"),
    Position(ticker="AMZN",  company="Amazon.com Inc",  shares=42,  color="#ec4899"),
    Position(ticker="GOOGL", company="Alphabet Inc",    shares=28,  color="#6366f1"),
    Position(ticker="META",  company="Meta Platforms",  shares=12,  color="#14b8a6"),
]

BROKERS = [
    Broker(name="Fidelity",  accounts_label="2 accounts", value_usd=184320),
    Broker(name="Robinhood", accounts_label="1 account",  value_usd=88001),
    Broker(name="Schwab",    accounts_label="IRA",        value_usd=12400),
]


async def seed():
    await init_db()
    async with AsyncSessionLocal() as db:
        for obj in POSITIONS + BROKERS:
            db.add(obj)
        await db.commit()
    print("Seeded positions and brokers.")


if __name__ == "__main__":
    asyncio.run(seed())
