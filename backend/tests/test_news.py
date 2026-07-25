# backend/tests/test_news.py
import pytest
from datetime import datetime, timezone
from models import NewsItem


@pytest.mark.asyncio
async def test_news_requires_auth(client):
    resp = await client.get("/api/v1/news")
    assert resp.status_code == 403


@pytest.mark.asyncio
async def test_news_empty(free_client):
    # News is available to every logged-in tier, including free
    resp = await free_client.get("/api/v1/news")
    assert resp.status_code == 200
    assert resp.json() == []


@pytest.mark.asyncio
async def test_news_returns_items(free_client, db_session):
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

    resp = await free_client.get("/api/v1/news")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1
    assert data[0]["ticker"] == "NVDA"
    # Relevance rule: "high" impact is downgraded to "medium" when the story
    # doesn't touch the user's positions or watchlist — this user holds nothing.
    assert data[0]["impact"] == "medium"
    assert data[0]["macroVector"] == "risk-on"
    assert "ago" in data[0]
    assert isinstance(data[0]["affectedTickers"], list)


# ─── Regression: same article shown twice in the feed ─────────────────────────
# 2026-07-25: the same article gets ingested once per relevant ticker (see
# uq_news_ticker_url), so a story touching two of the user's holdings existed
# as two identical-looking rows (same headline/source/timestamp) back to back
# in the feed. /news now dedups by URL, merging every duplicate's ticker into
# the kept row's affected list.

@pytest.mark.asyncio
async def test_news_dedups_same_article_across_tickers(free_client, db_session):
    same_url = "https://example.com/big-tech-earnings"
    db_session.add_all([
        NewsItem(
            ticker="META", headline="Big Tech Earnings To Keep Next Week Busy",
            source="SeekingAlpha", impact="high", macro_vector="neutral",
            fetched_at=datetime.now(timezone.utc), url=same_url,
        ),
        NewsItem(
            ticker="MSFT", headline="Big Tech Earnings To Keep Next Week Busy",
            source="SeekingAlpha", impact="high", macro_vector="neutral",
            fetched_at=datetime.now(timezone.utc), url=same_url,
        ),
    ])
    await db_session.commit()

    resp = await free_client.get("/api/v1/news")
    assert resp.status_code == 200
    data = resp.json()
    assert len(data) == 1  # not 2 — same article, shown once
    # The ticker that didn't "win" as primary is still recorded as affected,
    # so relevance for either holding still triggers off this one row.
    assert "MSFT" in data[0]["affectedTickers"] or data[0]["ticker"] == "MSFT"


@pytest.mark.asyncio
async def test_news_distinct_articles_not_merged(free_client, db_session):
    db_session.add_all([
        NewsItem(
            ticker="AAPL", headline="Apple ships new chip", source="Reuters",
            impact="low", macro_vector="neutral", fetched_at=datetime.now(timezone.utc),
            url="https://example.com/apple-chip",
        ),
        NewsItem(
            ticker="GOOGL", headline="Google announces AI model", source="Reuters",
            impact="low", macro_vector="neutral", fetched_at=datetime.now(timezone.utc),
            url="https://example.com/google-ai",
        ),
    ])
    await db_session.commit()

    resp = await free_client.get("/api/v1/news")
    assert resp.status_code == 200
    assert len(resp.json()) == 2  # genuinely different articles stay separate
