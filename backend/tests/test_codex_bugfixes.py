"""Regression tests for Codex Diff parity upgrades and P0/P1 reliability fixes."""

from __future__ import annotations

import asyncio
import json
import shutil
import subprocess
import sys
from pathlib import Path

import pytest

from app.plugins.git_tools import (
    _truncate_patch_safely,
    get_file_git_diff,
    get_workspace_git_summary,
)
from app.plugins.workspace_tools import RunCommandTool
from app.schemas import ChatRequest
from app.services import automation_service, chat_service, llm_router


@pytest.mark.asyncio
@pytest.mark.skipif(not shutil.which("git"), reason="Git is required")
async def test_git_summary_all_scope_untracked_stats_and_empty_file(tmp_path: Path):
    def git(*args: str) -> None:
        subprocess.run(["git", *args], cwd=tmp_path, check=True, capture_output=True)

    git("init", "-q")
    tracked = tmp_path / "app.py"
    tracked.write_text("line1\nline2\n", encoding="utf-8")
    git("add", "--", "app.py")
    git(
        "-c", "user.name=Test",
        "-c", "user.email=test@example.invalid",
        "-c", "commit.gpgsign=false",
        "commit", "-qm", "init",
    )

    tracked.write_text("line1\nstaged2\n", encoding="utf-8")
    git("add", "--", "app.py")
    tracked.write_text("line1\nworking2\nadded3\n", encoding="utf-8")

    untracked_space = tmp_path / "note with space.txt"
    untracked_space.write_text("a\nb\nc\n", encoding="utf-8")
    empty_file = tmp_path / "empty.txt"
    empty_file.write_text("", encoding="utf-8")

    summary = await get_workspace_git_summary(str(tmp_path))
    assert "all" in summary["scopes"]
    all_scope = summary["scopes"]["all"]
    all_paths = {f["path"]: f for f in all_scope["files"]}
    assert "app.py" in all_paths
    assert "note with space.txt" in all_paths
    assert all_paths["note with space.txt"]["additions"] == 3
    assert all_paths["empty.txt"]["additions"] == 0
    assert "+working2" in all_scope["diff"]
    assert "+added3" in all_scope["diff"]

    # File diff with scope="all"
    diff_all = await get_file_git_diff(str(tmp_path), "app.py", "all")
    assert "+working2" in diff_all["diff"]

    # Untracked file with space in name
    diff_space = await get_file_git_diff(str(tmp_path), "note with space.txt", "all")
    assert "+a" in diff_space["diff"]

    # Empty untracked file returns explicit sentinel instead of invalid @@ -0,0 +1,0 @@
    diff_empty = await get_file_git_diff(str(tmp_path), "empty.txt", "unstaged")
    assert diff_empty["diff"] == "(empty file)"


def test_truncate_patch_safely_no_header_boundary():
    huge_single_file = "diff --git a/big.txt b/big.txt\n" + ("+x\n" * 500)
    trimmed, truncated = _truncate_patch_safely(huge_single_file, limit=200)
    assert truncated is True
    assert trimmed == ""

    two_files = (
        "diff --git a/a.txt b/a.txt\n+one\n"
        "diff --git a/b.txt b/b.txt\n" + ("+two\n" * 100)
    )
    trimmed2, truncated2 = _truncate_patch_safely(two_files, limit=60)
    assert truncated2 is True
    assert "a/a.txt" in trimmed2
    assert "a/b.txt" not in trimmed2


@pytest.mark.asyncio
async def test_run_command_cancellation_kills_child_process(tmp_path: Path):
    marker = tmp_path / "should_not_exist.txt"
    script = tmp_path / "delayed.py"
    script.write_text(
        f"import time; time.sleep(2.0); open(r'{marker}', 'w').write('written')\n",
        encoding="utf-8",
    )
    cmd = f'"{sys.executable}" "{script}"'
    task = asyncio.create_task(
        RunCommandTool().execute({"command": cmd}, context={"workspace_path": str(tmp_path)})
    )
    await asyncio.sleep(0.3)
    task.cancel()
    with pytest.raises(asyncio.CancelledError):
        await task
    await asyncio.sleep(2.2)
    assert not marker.exists()


@pytest.mark.asyncio
async def test_automation_marks_sse_error_as_failed(client, monkeypatch):
    prov = (
        await client.post(
            "/api/providers",
            json={
                "name": "ErrProv",
                "provider_type": "openai_compatible",
                "base_url": "https://example.invalid/v1",
                "api_key": "sk-err-1234",
                "models": ["err-model"],
            },
        )
    ).json()
    auto = (
        await client.post(
            "/api/automations",
            json={
                "name": "Fail Check",
                "prompt": "run check",
                "provider_id": prov["id"],
                "model": "err-model",
            },
        )
    ).json()

    async def fake_stream(_turn):
        yield 'data: {"type": "error", "message": "upstream boom"}\n\n'

    monkeypatch.setattr(automation_service, "stream_chat_turn", fake_stream)
    res = await automation_service.run_automation_now(auto["id"])
    assert res["status"].startswith("error:")
    assert "upstream boom" in res["status"]


@pytest.mark.asyncio
@pytest.mark.skipif(not shutil.which("git"), reason="Git is required")
async def test_auto_review_failure_and_custom_instructions(client, monkeypatch, tmp_path: Path):
    repo = tmp_path / "repo"
    repo.mkdir(parents=True, exist_ok=True)

    def git(*args: str) -> None:
        subprocess.run(["git", *args], cwd=repo, check=True, capture_output=True)

    git("init", "-q")
    f = repo / "demo.py"
    f.write_text("x = 1\n", encoding="utf-8")
    git("add", "--", "demo.py")
    git(
        "-c", "user.name=Test",
        "-c", "user.email=test@example.invalid",
        "-c", "commit.gpgsign=false",
        "commit", "-qm", "init",
    )
    f.write_text("x = 2\n", encoding="utf-8")

    proj = (
        await client.post(
            "/api/projects",
            json={"name": "ReviewProj", "description": "", "system_prompt": "", "workspace_path": str(repo)},
        )
    ).json()

    # 1. No provider -> honest failure, never fake reviewed_files > 0
    res_no_prov = (await client.post(f"/api/projects/{proj['id']}/auto-review")).json()
    assert res_no_prov["ok"] is False
    assert res_no_prov["status"] == "failed"
    assert res_no_prov["reviewed_files"] == 0
    assert res_no_prov["total_files"] == 1

    # 2. Configure provider + custom code_review_instructions -> verify injected & failure handled
    await client.post(
        "/api/providers",
        json={
            "name": "ReviewMock",
            "provider_type": "openai_compatible",
            "base_url": "https://example.invalid/v1",
            "api_key": "sk-rev-1234",
            "models": ["rev-model"],
        },
    )
    await client.put(
        "/api/settings",
        json={"code_review_instructions": "重点检查安全边界"},
    )

    captured: list[dict] = []

    async def fake_ok_stream(**kwargs):
        captured.extend(kwargs.get("messages") or [])
        yield {"type": "delta", "content": "## Review OK\nNo issues."}

    monkeypatch.setattr(llm_router, "stream_chat", fake_ok_stream)
    res_ok = (await client.post(f"/api/projects/{proj['id']}/auto-review")).json()
    assert res_ok["ok"] is True
    assert res_ok["status"] == "completed"
    assert res_ok["reviewed_files"] == 1
    assert any("重点检查安全边界" in (m.get("content") or "") for m in captured)

    async def fake_fail_stream(**_kwargs):
        raise RuntimeError("model offline")
        yield  # pragma: no cover

    monkeypatch.setattr(llm_router, "stream_chat", fake_fail_stream)
    res_fail = (await client.post(f"/api/projects/{proj['id']}/auto-review")).json()
    assert res_fail["ok"] is False
    assert res_fail["status"] == "failed"
    assert res_fail["reviewed_files"] == 0
    assert "model offline" in res_fail["error"]


@pytest.mark.asyncio
async def test_unbound_session_does_not_auto_load_workspace_tools(client):
    prov = (
        await client.post(
            "/api/providers",
            json={
                "name": "UnboundProv",
                "provider_type": "openai_compatible",
                "base_url": "https://example.invalid/v1",
                "api_key": "sk-unb-1234",
                "models": ["m1"],
                "supports_tools": True,
            },
        )
    ).json()
    sess = (
        await client.post(
            "/api/sessions",
            json={"provider_id": prov["id"], "model": "m1"},
        )
    ).json()

    turn = await chat_service.prepare_chat_turn(
        sess["id"],
        ChatRequest(content="Hello", enabled_tools=[]),
    )
    active_names = set(turn["active_tools"].keys())
    assert "write_file" not in active_names
    assert "run_command" not in active_names
    assert "list_dir" not in active_names
