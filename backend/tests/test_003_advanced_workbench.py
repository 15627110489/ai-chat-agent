"""Tests for Spec 003 (Codex Advanced Workbench):
- M1: edit_file surgical replacement, session goals CRUD, context compaction (/compact)
- M2: workspace file tree, file save, per-file git diff & git action validation
- M3: visualize_data tool & Markdown -> DOCX export
- M4: online SKILL.md creation
"""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import pytest
from httpx import AsyncClient

from app.plugins import load_active_tools
from app.plugins.visualize_tool import VisualizeDataTool
from app.plugins.workspace_tools import EditFileTool


def test_edit_file_surgical_replacement(tmp_path: Path):
    f = tmp_path / "app.py"
    f.write_text("def greet():\n    return 'hello'\n", encoding="utf-8")

    tool = EditFileTool()
    res_json = asyncio.run(
        tool.execute(
            {"path": "app.py", "target": "return 'hello'", "replacement": "return 'codex'"},
            context={"workspace_path": str(tmp_path)},
        )
    )
    res = json.loads(res_json)
    assert res["ok"] is True
    assert res["replacements"] == 1
    assert "return 'codex'" in f.read_text(encoding="utf-8")

    # Missing target fails cleanly
    err_res = json.loads(
        asyncio.run(
            tool.execute(
                {"path": "app.py", "target": "nonexistent", "replacement": "x"},
                context={"workspace_path": str(tmp_path)},
            )
        )
    )
    assert "error" in err_res


@pytest.mark.asyncio
async def test_session_goals_and_compact(client: AsyncClient):
    s = (await client.post("/api/sessions", json={"title": "Long Task"})).json()
    sid = s["id"]

    g_res = await client.put(
        f"/api/sessions/{sid}/goals",
        json={
            "goals": [
                {"id": "g1", "title": "Design spec", "status": "done"},
                {"id": "g2", "title": "Implement M1-M4", "status": "in_progress"},
            ]
        },
    )
    assert g_res.status_code == 200
    assert len(g_res.json()["goals"]) == 2
    assert g_res.json()["goals"][0]["status"] == "done"

    c_res = await client.post(f"/api/sessions/{sid}/compact")
    assert c_res.status_code == 200
    assert c_res.json()["compacted"] is False  # no messages yet


@pytest.mark.asyncio
async def test_project_tree_file_save_and_skill_creation(client: AsyncClient, tmp_path: Path):
    (tmp_path / "README.md").write_text("# Hello", encoding="utf-8")
    (tmp_path / "src").mkdir()
    (tmp_path / "src" / "main.py").write_text("print(1)\n", encoding="utf-8")

    proj = (
        await client.post("/api/projects", json={"name": "Workbench", "workspace_path": str(tmp_path)})
    ).json()
    pid = proj["id"]

    tree_res = await client.get(f"/api/projects/{pid}/tree")
    assert tree_res.status_code == 200
    names = [n["name"] for n in tree_res.json()["tree"]]
    assert "src" in names and "README.md" in names

    save_res = await client.put(
        f"/api/projects/{pid}/file",
        json={"path": "AGENTS.md", "content": "# Updated Rules\nRun tests.\n"},
    )
    assert save_res.status_code == 200
    assert (tmp_path / "AGENTS.md").read_text(encoding="utf-8").startswith("# Updated Rules")

    read_res = await client.get(f"/api/projects/{pid}/file", params={"path": "AGENTS.md"})
    assert read_res.status_code == 200
    assert read_res.json()["language"] == "markdown"

    skill_res = await client.post(
        f"/api/projects/{pid}/skills",
        json={"name": "code-review", "description": "Review PR diffs", "instructions": "# Review Steps"},
    )
    assert skill_res.status_code == 201
    assert (tmp_path / ".agents" / "skills" / "code-review" / "SKILL.md").is_file()


@pytest.mark.asyncio
async def test_visualize_tool_and_docx_export(client: AsyncClient):
    vtool = VisualizeDataTool()
    out = json.loads(
        await vtool.execute(
            {"title": "Latency", "chart_type": "bar", "labels": ["A", "B"], "values": [12, 34]}
        )
    )
    assert out["artifact_type"] == "chart"
    assert out["chart_type"] == "bar"

    docx_res = await client.post(
        "/api/media/export-docx",
        json={"title": "Codex Parity Report", "markdown": "# Summary\n\n- Item 1\n- Item 2\n\nAll good."},
    )
    assert docx_res.status_code == 200
    assert "wordprocessingml.document" in docx_res.headers["content-type"]
    assert docx_res.content[:2] == b"PK"  # valid OOXML zip header

    tools = await load_active_tools(["workspace", "web_search"], True, "ask")
    for name in ("edit_file", "manage_goals", "visualize_data"):
        assert name in tools
