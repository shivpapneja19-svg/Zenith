# backend/tests/test_portfolio.py
import pytest


@pytest.mark.asyncio
async def test_health(client):
    resp = await client.get("/health")
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}


@pytest.mark.asyncio
async def test_positions_empty(client):
    resp = await client.get("/api/v1/portfolio/positions")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_brokers_empty(client):
    resp = await client.get("/api/v1/portfolio/brokers")
    assert resp.status_code == 200
    assert resp.json() == []
