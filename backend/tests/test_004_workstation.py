"""Tests for Spec 004 (Codex Autonomous Workstation):
- M1: Automations CRUD + run-now creating [Auto] session
- M2/M3: search_threads, handoff_thread, and auto-review endpoint
"""

from __future__ import annotations

import json
from pathlib import Path

import pytest
from httpx import AsyncClient

from app.plugins import load_active_tools
from app.plugins.thread_tools import HandoffThreadTool, SearchThreadsTool


@pytest.mark.asyncio
async def test_automations_crud_and_run_now(client: AsyncClient):
    res = await client.post(
        "/api/automations",
        json={
            "name": "Daily Repo Check",
            "prompt": "Check git status and summarize changes",
            "interval_minutes": 120,
            "enabled": True,
        },
    )
    assert res.status_code == 201
    auto = res.json()
    aid = auto["id"]
    assert auto["name"] == "Daily Repo Check"

    listed = (await client.get("/api/automations")).json()
    assert any(a["id"] == aid for a in listed)

    upd = await client.put(f"/api/automations/{aid}", json={"enabled": False, "interval_minutes": 30})
    assert upd.status_code == 200
    assert upd.json()["enabled"] is False
    assert upd.json()["interval_minutes"] == 30

    # Trigger run-now (no provider configured in test DB -> creates [Auto] session cleanly)
    run_res = await client.post(f"/api/automations/{aid}/run")
    assert run_res.status_code == 200
    data = run_res.json()
    assert data["session_id"]
    assert data["status"] == "skipped:no_provider"

    del_res = await client.delete(f"/api/automations/{aid}")
    assert del_res.status_code == 204


@pytest.mark.asyncio
async def test_thread_tools_and_registration(client: AsyncClient):
    tools = await load_active_tools(["workspace"], True, "ask")
    assert "search_threads" in tools
    assert "handoff_thread" in tools

    handoff = HandoffThreadTool()
    out = json.loads(
        await handoff.execute(
            {"title": "Phase 2 Handoff", "summary": "Completed phase 1", "next_steps": "Build phase 2"}
        )
    )
    assert out["created"] is True
    sid = out["session_id"]

    sess = (await client.get(f"/api/sessions/{sid}")).json()
    assert sess["title"] == "Phase 2 Handoff"
    assert "Completed phase 1" in sess["compacted_summary"]

    search = SearchThreadsTool()
    s_out = json.loads(await search.execute({"query": "nonexistent_xyz"}))
    assert s_out["matches"] == []
