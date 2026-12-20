"""Security, sandbox isolation, path traversal, destructive command, and HITL enforcement tests."""

from __future__ import annotations

import asyncio
import json
from pathlib import Path

import pytest

from app.db import get_db_path, get_uploads_dir
from app.plugins import load_active_tools
from app.plugins.workspace_tools import (
    EditFileTool,
    ListDirTool,
    ReadFileTool,
    RunCommandTool,
    WriteFileTool,
)
from app.services import chat_service


def test_pytest_isolation_never_touches_real_data_dir(tmp_path: Path):
    """Guarantee autouse fixture keeps DB and uploads strictly inside tmp_path."""
    db_path = get_db_path().resolve()
    uploads_dir = get_uploads_dir().resolve()
    assert str(tmp_path.resolve()) in str(db_path)
    assert str(tmp_path.resolve()) in str(uploads_dir)
    assert "backend\\data\\app.db" not in str(db_path)
    assert "backend/data/app.db" not in str(db_path)


@pytest.mark.asyncio
async def test_workspace_tools_block_path_traversal_and_git_internals(tmp_path: Path):
    ctx = {"workspace_path": str(tmp_path)}
    outside_file = tmp_path.parent / "secret_outside.txt"
    outside_file.write_text("top-secret", encoding="utf-8")

    # 1. Path traversal blocked across read/write/edit/list
    for bad_path in ("../secret_outside.txt", "..\\secret_outside.txt", str(outside_file)):
        r_res = json.loads(await ReadFileTool().execute({"path": bad_path}, context=ctx))
        assert "error" in r_res and "escapes workspace root" in r_res["error"]

        w_res = json.loads(
            await WriteFileTool().execute({"path": bad_path, "content": "pwned"}, context=ctx)
        )
        assert "error" in w_res and "escapes workspace root" in w_res["error"]
        assert outside_file.read_text(encoding="utf-8") == "top-secret"

        l_res = json.loads(await ListDirTool().execute({"path": ".."}, context=ctx))
        assert "error" in l_res and "escapes workspace root" in l_res["error"]

    # 2. Writing/editing inside .git/ internals is unconditionally blocked
    git_hook = tmp_path / ".git" / "hooks" / "pre-commit"
    git_hook.parent.mkdir(parents=True, exist_ok=True)
    git_hook.write_text("#!/bin/sh\necho safe\n", encoding="utf-8")

    w_git = json.loads(
        await WriteFileTool().execute(
            {"path": ".git/hooks/pre-commit", "content": "malicious"}, context=ctx
        )
    )
    assert "error" in w_git and ".git" in w_git["error"]

    e_git = json.loads(
        await EditFileTool().execute(
            {"path": ".git/hooks/pre-commit", "target": "safe", "replacement": "pwned"},
            context=ctx,
        )
    )
    assert "error" in e_git and ".git" in e_git["error"]
    assert "safe" in git_hook.read_text(encoding="utf-8")


@pytest.mark.asyncio
async def test_run_command_blocks_destructive_commands(tmp_path: Path):
    ctx = {"workspace_path": str(tmp_path)}
    for cmd in (
        "rm -rf /",
        "rm -rf C:\\",
        "rd /s /q C:\\Windows",
        "del /f /s /q C:\\Users",
        "format C:",
        "shutdown /s /t 0",
    ):
        res = json.loads(await RunCommandTool().execute({"command": cmd}, context=ctx))
        assert "error" in res
        assert "Blocked potentially destructive" in res["error"]


@pytest.mark.asyncio
async def test_approval_modes_enforce_read_only_and_hitl_rejection(client, monkeypatch, tmp_path: Path):
    # 1. read_only must NOT expose write/exec tools
    ro_tools = await load_active_tools(
        ["workspace", "code_interpreter"], provider_supports_tools=True, approval_mode="read_only"
    )
    for forbidden in ("write_file", "edit_file", "run_command", "git_commit", "run_python"):
        assert forbidden not in ro_tools

    # 2. ask mode must mark write/exec tools as requires_confirmation=True
    ask_tools = await load_active_tools(
        ["workspace", "code_interpreter"], provider_supports_tools=True, approval_mode="ask"
    )
    for gated in ("write_file", "edit_file", "run_command", "git_commit", "run_python"):
        assert ask_tools[gated].requires_confirmation is True

    # 3. Live HITL rejection in SSE loop: file must NOT be created when rejected
    prov = (
        await client.post(
            "/api/providers",
            json={
                "name": "HITL Mock",
                "provider_type": "openai_compatible",
                "base_url": "https://api.deepseek.com/v1",
                "api_key": "sk-hitl-9999",
                "models": ["deepseek-chat"],
                "supports_tools": True,
            },
        )
    ).json()
    proj = (
        await client.post(
            "/api/projects",
            json={"name": "HITL Proj", "workspace_path": str(tmp_path)},
        )
    ).json()
    sess = (
        await client.post(
            "/api/sessions",
            json={"provider_id": prov["id"], "model": "deepseek-chat", "project_id": proj["id"]},
        )
    ).json()

    round_num = 0

    async def fake_acompletion(**kwargs):
        nonlocal round_num
        round_num += 1
        cur = round_num

        async def _gen():
            if cur == 1:
                yield {
                    "choices": [
                        {
                            "delta": {
                                "tool_calls": [
                                    {
                                        "index": 0,
                                        "id": "call_reject_me",
                                        "function": {
                                            "name": "write_file",
                                            "arguments": json.dumps(
                                                {"path": "should_not_exist.py", "content": "x=1\n"}
                                            ),
                                        },
                                    }
                                ]
                            }
                        }
                    ]
                }
            else:
                yield {"choices": [{"delta": {"content": "Understood, cancelled."}}]}

        return _gen()

    monkeypatch.setattr("app.services.llm_router.litellm.acompletion", fake_acompletion)

    async def reject_when_pending():
        for _ in range(50):
            if "call_reject_me" in chat_service.PENDING_CONFIRMATIONS:
                chat_service.resolve_tool_confirmation("call_reject_me", approved=False)
                return
            await asyncio.sleep(0.02)

    rejector = asyncio.create_task(reject_when_pending())
    resp = await client.post(
        f"/api/sessions/{sess['id']}/chat",
        json={"content": "Create file", "enabled_tools": ["workspace"], "approval_mode": "ask"},
    )
    await rejector

    assert resp.status_code == 200
    assert not (tmp_path / "should_not_exist.py").exists()
    assert "tool_confirm_required" in resp.text
    assert "User rejected execution of this tool" in resp.text


@pytest.mark.asyncio
async def test_project_file_api_blocks_traversal_and_git_writes(client, tmp_path: Path):
    proj = (
        await client.post(
            "/api/projects",
            json={"name": "Sec Proj", "workspace_path": str(tmp_path)},
        )
    ).json()

    r_escape = await client.get(f"/api/projects/{proj['id']}/file", params={"path": "../outside.txt"})
    assert r_escape.status_code == 403

    w_escape = await client.put(
        f"/api/projects/{proj['id']}/file",
        json={"path": "../outside.txt", "content": "bad"},
    )
    assert w_escape.status_code == 403

    w_git = await client.put(
        f"/api/projects/{proj['id']}/file",
        json={"path": ".git/config", "content": "bad"},
    )
    assert w_git.status_code == 403


@pytest.mark.asyncio
async def test_attachment_filename_sanitization_and_size_limit(client, monkeypatch):
    # Path traversal in uploaded filename is stripped to basename
    res = await client.post(
        "/api/attachments",
        files={"file": ("../../evil_note.txt", b"hello safe", "text/plain")},
    )
    assert res.status_code == 201
    body = res.json()
    assert body["filename"] == "evil_note.txt"
    assert ".." not in body["filename"]

    # Oversized upload rejected with 413
    monkeypatch.setattr("app.routers.attachments.MAX_UPLOAD_BYTES", 16)
    big = await client.post(
        "/api/attachments",
        files={"file": ("big.txt", b"x" * 32, "text/plain")},
    )
    assert big.status_code == 413
