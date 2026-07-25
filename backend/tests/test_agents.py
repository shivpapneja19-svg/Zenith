# backend/tests/test_agents.py
import pytest
from unittest.mock import patch

from models import NewsItem


def _chat_body(text="How is my portfolio?", agent_id="analyst"):
    return {"agent_id": agent_id, "messages": [{"role": "user", "content": text}]}


async def _mock_stream(agent_id, messages, portfolio_context=""):
    for chunk in ["Hello", " trader", "."]:
        yield chunk


@pytest.mark.asyncio
async def test_chat_requires_auth(client):
    resp = await client.post("/api/v1/agents/chat", json=_chat_body())
    assert resp.status_code == 403


# Tier-gate contract: free users get a 403 whose detail names the Operator
# plan — the frontend AIPanel relies on this status to show the upgrade
# pitch instead of a "backend unreachable" error.
@pytest.mark.asyncio
async def test_chat_free_tier_gated(free_client):
    resp = await free_client.post("/api/v1/agents/chat", json=_chat_body())
    assert resp.status_code == 403
    assert "Operator" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_briefing_free_tier_gated(free_client):
    resp = await free_client.get("/api/v1/agents/briefing")
    assert resp.status_code == 403
    assert "Operator" in resp.json()["detail"]


@pytest.mark.asyncio
async def test_chat_returns_stream_for_paid(paid_client):
    with patch("routers.agents.stream_agent_response", side_effect=_mock_stream):
        resp = await paid_client.post("/api/v1/agents/chat", json=_chat_body())
    assert resp.status_code == 200
    assert "Hello trader." in resp.text


# ─── Regression: agents were blind to news and macro ──────────────────────────
# 2026-07-16: every agent (including "Market Researcher", whose whole persona
# is macro/sector coverage) only ever received portfolio positions — never
# the market regime, macro synthesis, or news the rest of the app shows.
# Chat now gets the same market context the briefing does, for every agent.

@pytest.mark.asyncio
async def test_chat_context_includes_market_and_relevant_news(paid_client, paid_user, db_session):
    db_session.add_all([
        NewsItem(
            ticker="AAPL", headline="Apple held news item", source="Wire",
            impact="high", macro_vector="risk-on", affected_tickers="AAPL",
        ),
        NewsItem(
            ticker="ZZZZ", headline="Unrelated low-impact item", source="Wire",
            impact="low", macro_vector="neutral",
        ),
    ])
    await db_session.commit()

    captured = {}

    async def _capture_stream(agent_id, messages, portfolio_context=""):
        captured["agent_id"] = agent_id
        captured["context"] = portfolio_context
        yield "ok"

    with patch("routers.agents.stream_agent_response", side_effect=_capture_stream):
        resp = await paid_client.post(
            "/api/v1/agents/chat", json=_chat_body(agent_id="researcher")
        )

    assert resp.status_code == 200
    ctx = captured["context"]
    # Market regime and macro synthesis must reach every agent, not just briefing.
    assert "Regime:" in ctx
    assert "Macro:" in ctx
    # Held/watched news surfaces; unrelated low-impact noise does not.
    assert "Apple held news item" in ctx
    assert "HELD/WATCHED" in ctx
    assert "Unrelated low-impact item" not in ctx


@pytest.mark.asyncio
async def test_briefing_uses_same_market_context_builder(paid_client, paid_user, db_session):
    db_session.add(NewsItem(
        ticker="AAPL", headline="Briefing-relevant item", source="Wire",
        impact="high", macro_vector="hawkish", affected_tickers="AAPL",
    ))
    await db_session.commit()

    captured = {}

    async def _capture_stream(agent_id, messages, portfolio_context=""):
        captured["prompt"] = messages[0]["content"]
        yield "ok"

    with patch("routers.agents.stream_agent_response", side_effect=_capture_stream):
        resp = await paid_client.get("/api/v1/agents/briefing")

    assert resp.status_code == 200
    assert "Regime:" in captured["prompt"]
    assert "Briefing-relevant item" in captured["prompt"]


@pytest.mark.asyncio
async def test_list_agents(client):
    resp = await client.get("/api/v1/agents")
    assert resp.status_code == 200
    ids = {a["id"] for a in resp.json()}
    assert "analyst" in ids
