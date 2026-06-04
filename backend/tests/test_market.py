# backend/tests/test_market.py
import pytest


@pytest.mark.asyncio
async def test_prices_empty(client):
    resp = await client.get("/api/v1/market/prices")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_metrics_always_returns_three_cards(client):
    resp = await client.get("/api/v1/market/metrics")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 3
    labels = [m["label"] for m in data]
    assert "Total Value" in labels
    assert "Day Return" in labels
    assert "Cash Available" in labels
