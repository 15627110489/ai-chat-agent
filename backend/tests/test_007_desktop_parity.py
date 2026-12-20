"""Tests for Spec 007: ChatGPT Desktop (26.1215) parity backend APIs and prompt fixes."""

from __future__ import annotations

import json
from pathlib import Path

import pytest

from app.services import chat_service
from app.schemas import ChatRequest


@pytest.mark.asyncio
async def test_storage_summary_and_cleanup(client):
    # Create one active and one archived session
    s1 = (await client.post("/api/sessions", json={"title": "Active Chat"})).json()
    s2 = (await client.post("/api/sessions", json={"title": "Old Archived"})).json()
    await client.patch(f"/api/sessions/{s2['id']}", json={"is_archived": True})

    summary = (await client.get("/api/storage/summary")).json()
    assert summary["total_sessions"] == 2
    assert summary["archived_count"] == 1
    assert summary["db_bytes"] > 0
    assert summary["total_bytes"] >= summary["db_bytes"]

    # Export includes sessions & messages
    exp = (await client.get("/api/export/workspace")).json()
    assert "sessions" in exp and "messages" in exp
    assert len(exp["sessions"]) == 2

    # Clean up archived only
    cleaned = (await client.post("/api/storage/cleanup", json={"archived_only": True})).json()
    assert cleaned["deleted_sessions"] == 1

    remaining = (await client.get("/api/sessions", params={"include_archived": True})).json()
    assert len(remaining) == 1
    assert remaining[0]["id"] == s1["id"]


@pytest.mark.asyncio
async def test_workspace_agents_md_isolated(client, tmp_path: Path, monkeypatch):
    monkeypatch.setenv("AI_CHAT_WORKSPACE_ROOT", str(tmp_path))

    get_empty = (await client.get("/api/workspace/agents-md")).json()
    assert get_empty["exists"] is False
    assert get_empty["content"] == ""

    put_res = (
        await client.put(
            "/api/workspace/agents-md",
            json={"content": "# Test AGENTS.md\nAlways run pytest.\n"},
        )
    ).json()
    assert put_res["exists"] is True
    assert (tmp_path / "AGENTS.md").read_text(encoding="utf-8").startswith("# Test AGENTS.md")


@pytest.mark.asyncio
async def test_workspace_run_python(client):
    res = (
        await client.post(
            "/api/workspace/run-python",
            json={"code": "print(7 * 6)", "session_id": "test-007-py"},
        )
    ).json()
    assert res["exit_code"] == 0
    assert "42" in res["stdout"]


@pytest.mark.asyncio
async def test_prepare_chat_turn_auto_web_search_citation_and_effort(client):
    prov = (
        await client.post(
            "/api/providers",
            json={
                "name": "DeepSeek 007",
                "provider_type": "openai_compatible",
                "base_url": "https://api.deepseek.com/v1",
                "api_key": "sk-007-1234",
                "models": ["deepseek-chat"],
                "supports_tools": True,
            },
        )
    ).json()
    sess = (
        await client.post(
            "/api/sessions",
            json={"provider_id": prov["id"], "model": "deepseek-chat"},
        )
    ).json()

    turn = await chat_service.prepare_chat_turn(
        sess["id"],
        ChatRequest(content="Latest news?", enabled_tools=[], reasoning_effort="high"),
    )
    sys_msg = turn["llm_messages"][0]["content"]
    assert "[1]" in sys_msg
    assert turn["reasoning_effort"] == "high"
    assert "High" in sys_msg
