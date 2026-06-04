# backend/tests/test_agents.py
import pytest
from unittest.mock import patch, AsyncMock


@pytest.mark.asyncio
async def test_chat_returns_stream(client):
    async def mock_stream(message, portfolio_context=""):
        for chunk in ["Hello", " trader", "."]:
            yield chunk

    with patch("routers.agents.stream_agent_response", side_effect=mock_stream):
        resp = await client.post("/api/v1/agents/chat", json={"message": "How is my portfolio?"})
        assert resp.status_code == 200
        assert "Hello" in resp.text


@pytest.mark.asyncio
async def test_chat_empty_message_returns_200(client):
    async def mock_stream(message, portfolio_context=""):
        yield "I need more context to help you."

    with patch("routers.agents.stream_agent_response", side_effect=mock_stream):
        resp = await client.post("/api/v1/agents/chat", json={"message": ""})
        assert resp.status_code == 200
