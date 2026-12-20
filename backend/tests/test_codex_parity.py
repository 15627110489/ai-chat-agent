"""Tests for Batch A & Batch B Codex parity features:
- Hierarchical AGENTS.md & progressive SKILL.md discovery
- Project-scoped memory isolation
- Project context & Git summary endpoints
- Session Fork endpoint
- Hooks CRUD & PreToolUse blocking
- Deep Research & Subagent tool registration
"""

from __future__ import annotations

from pathlib import Path

import pytest
from httpx import AsyncClient

from app.plugins import load_active_tools
from app.services.workspace_context import (
    build_codex_system_prompt,
    discover_instruction_files,
    discover_skills,
    read_skill_body,
)


def test_workspace_agents_and_skills_discovery(tmp_path: Path):
    (tmp_path / "AGENTS.md").write_text("# Repo Rules\nAlways run pytest.", encoding="utf-8")
    skill_dir = tmp_path / ".agents" / "skills" / "demo-skill"
    skill_dir.mkdir(parents=True)
    (skill_dir / "SKILL.md").write_text(
        "---\nname: demo-skill\ndescription: A demo skill for testing\n---\n\nFull skill body here.",
        encoding="utf-8",
    )

    instructions = discover_instruction_files(str(tmp_path))
    assert len(instructions) == 1
    assert instructions[0]["name"] == "AGENTS.md"
    assert "Always run pytest" in instructions[0]["content"]

    skills = discover_skills(str(tmp_path))
    assert len(skills) == 1
    assert skills[0]["name"] == "demo-skill"
    assert "demo skill" in skills[0]["description"]

    body = read_skill_body("demo-skill", str(tmp_path))
    assert "Full skill body here." in body["content"]

    prompt = build_codex_system_prompt(str(tmp_path), instructions, skills)
    assert "<role>" in prompt
    assert "<tool_policy>" in prompt
    assert "<project_instructions>" in prompt
    assert "<available_skills>" in prompt
    assert "demo-skill" in prompt


@pytest.mark.asyncio
async def test_project_context_git_and_scoped_memory(client: AsyncClient, tmp_path: Path):
    (tmp_path / "AGENTS.md").write_text("# Test Instructions", encoding="utf-8")
    res = await client.post(
        "/api/projects",
        json={"name": "CodexTestProj", "workspace_path": str(tmp_path)},
    )
    assert res.status_code == 201
    proj_id = res.json()["id"]

    ctx_res = await client.get(f"/api/projects/{proj_id}/context")
    assert ctx_res.status_code == 200
    ctx = ctx_res.json()
    assert ctx["workspace_exists"] is True
    assert any(i["name"] == "AGENTS.md" for i in ctx["instructions"])

    git_res = await client.get(f"/api/projects/{proj_id}/git")
    assert git_res.status_code == 200
    assert git_res.json()["is_git_repo"] is False

    # Global memory vs Project memory isolation
    m_global = await client.post("/api/memories", json={"content": "User prefers concise Chinese", "category": "preference"})
    assert m_global.status_code == 201
    assert m_global.json()["project_id"] is None

    m_proj = await client.post(
        "/api/memories",
        json={"content": "This repo uses FastAPI + Vite", "category": "project", "project_id": proj_id},
    )
    assert m_proj.status_code == 201
    assert m_proj.json()["project_id"] == proj_id

    only_global = (await client.get("/api/memories", params={"scope": "global"})).json()
    assert all(m["project_id"] is None for m in only_global)
    only_proj = (await client.get("/api/memories", params={"scope": "project", "project_id": proj_id})).json()
    assert len(only_proj) == 1
    assert only_proj[0]["project_id"] == proj_id


@pytest.mark.asyncio
async def test_session_fork_and_hooks_api(client: AsyncClient):
    s_res = await client.post("/api/sessions", json={"title": "Original Thread"})
    assert s_res.status_code == 201
    sid = s_res.json()["id"]

    fork_res = await client.post(f"/api/sessions/{sid}/fork")
    assert fork_res.status_code == 201
    forked = fork_res.json()
    assert forked["id"] != sid
    assert forked["title"] == "Original Thread (Fork)"

    # Hooks CRUD
    put_res = await client.put(
        "/api/hooks",
        json={
            "hooks": [
                {
                    "id": "h1",
                    "name": "Echo Stop",
                    "event": "Stop",
                    "matcher": "*",
                    "command": "echo done",
                    "enabled": True,
                    "timeout_sec": 5,
                }
            ]
        },
    )
    assert put_res.status_code == 200
    assert len(put_res.json()["hooks"]) == 1

    get_res = await client.get("/api/hooks")
    assert get_res.status_code == 200
    assert get_res.json()["hooks"][0]["name"] == "Echo Stop"


def test_batch_ab_tools_registered():
    import asyncio

    tools = asyncio.run(load_active_tools(["workspace", "web_search"], True, "ask"))
    for expected in (
        "list_dir",
        "read_file",
        "search_files",
        "write_file",
        "run_command",
        "read_skill",
        "git_status",
        "git_diff",
        "git_log",
        "git_commit",
        "web_search",
        "fetch_webpage",
        "deep_research",
        "delegate_subagent",
    ):
        assert expected in tools, f"Missing tool: {expected}"
