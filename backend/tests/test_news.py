# backend/tests/test_news.py
import pytest
from datetime import datetime, timezone
from models import NewsItem


@pytest.mark.asyncio
async def test_news_empty(client):
    resp = await client.get("/api/v1/news")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_news_returns_items(client, db_session):
    item = NewsItem(
        ticker="NVDA",
        headline="NVIDIA beats earnings by 12%",
        source="Reuters",
        impact="high",
        macro_vector="risk-on",
        fetched_at=datetime.now(timezone.utc),
    )
    db_session.add(item)
    await db_session.commit()

    resp = await client.get("/api/v1/news")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["ticker"] == "NVDA"
    assert data[0]["impact"] == "high"
    assert data[0]["macro_vector"] == "risk-on"
    assert "ago" in data[0]
    assert isinstance(data[0]["affected_tickers"], list)
