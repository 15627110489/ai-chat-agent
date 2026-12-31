"""End-to-end regression tests for Codex workspace tools, Windows subprocess safety, and multi-round SSE tool calling."""

from __future__ import annotations

import json
import sys
from pathlib import Path
from typing import Any

import pytest

from app.plugins.code_interpreter import CodeInterpreterTool
from app.plugins.workspace_tools import (
    EditFileTool,
    ListDirTool,
    ReadFileTool,
    RunCommandTool,
    SearchFilesTool,
    WriteFileTool,
)


@pytest.mark.asyncio
async def test_codex_workspace_and_python_tools_e2e(client, tmp_path: Path):
    ws = tmp_path / "workspace"
    ws.mkdir(parents=True, exist_ok=True)
    ctx = {"workspace_path": str(ws), "session_id": "test-codex-e2e"}

    # 1. Create a .py file
    wf_res = json.loads(
        await WriteFileTool().execute(
            {"path": "scripts/hello.py", "content": "print('hello from codex')\n"},
            context=ctx,
        )
    )
    assert wf_res["ok"] is True
    assert (ws / "scripts" / "hello.py").is_file()

    # 2. List & Read & Search
    ld_res = json.loads(await ListDirTool().execute({"path": "scripts"}, context=ctx))
    assert any(e["name"] == "hello.py" for e in ld_res["entries"])

    rf_res = json.loads(await ReadFileTool().execute({"path": "scripts/hello.py"}, context=ctx))
    assert "hello from codex" in rf_res["content"]

    sf_res = json.loads(await SearchFilesTool().execute({"query": "codex"}, context=ctx))
    assert len(sf_res["matches"]) == 1

    # 3. Surgical edit_file
    ef_res = json.loads(
        await EditFileTool().execute(
            {
                "path": "scripts/hello.py",
                "target": "hello from codex",
                "replacement": "hello edited codex",
            },
            context=ctx,
        )
    )
    assert ef_res["ok"] is True

    # 4. Run created .py file via run_command (Windows SelectorEventLoop safe)
    rc_res = json.loads(
        await RunCommandTool().execute(
            {"command": f'"{sys.executable}" scripts/hello.py'},
            context=ctx,
        )
    )
    assert rc_res["exit_code"] == 0
    assert "hello edited codex" in rc_res["stdout"]

    # 5. Execute Python via CodeInterpreterTool (Windows SelectorEventLoop safe)
    ci_res = json.loads(
        await CodeInterpreterTool().execute(
            {"code": "print(21 * 2)"},
            context=ctx,
        )
    )
    assert ci_res["exit_code"] == 0
    assert "42" in ci_res["stdout"]


@pytest.mark.asyncio
async def test_codex_multi_round_sse_preserves_reasoning_and_creates_py(client, monkeypatch, tmp_path: Path):
    # Create provider, project pointing to tmp_path, and session
    prov = (
        await client.post(
            "/api/providers",
            json={
                "name": "DeepSeek Mock",
                "provider_type": "openai_compatible",
                "base_url": "https://api.deepseek.com/v1",
                "api_key": "sk-test-1234",
                "models": ["deepseek-reasoner"],
                "supports_tools": True,
            },
        )
    ).json()

    proj = (
        await client.post(
            "/api/projects",
            json={"name": "Codex Tmp", "workspace_path": str(tmp_path), "color": "blue"},
        )
    ).json()

    sess = (
        await client.post(
            "/api/sessions",
            json={
                "title": "Codex E2E",
                "provider_id": prov["id"],
                "model": "deepseek-reasoner",
                "project_id": proj["id"],
            },
        )
    ).json()

    captured_calls: list[list[dict[str, Any]]] = []

    async def fake_acompletion(**kwargs):
        msgs = kwargs["messages"]
        captured_calls.append(list(msgs))
        round_idx = len(captured_calls)

        async def _gen():
            if round_idx == 1:
                yield {
                    "choices": [
                        {
                            "delta": {
                                "reasoning_content": "Let me create demo.py first.",
                                "tool_calls": [
                                    {
                                        "index": 0,
                                        "id": "call_wf_1",
                                        "function": {
                                            "name": "write_file",
                                            "arguments": json.dumps(
                                                {"path": "demo.py", "content": "print('codex ok')\n"}
                                            ),
                                        },
                                    }
                                ],
                            }
                        }
                    ]
                }
            elif round_idx == 2:
                yield {
                    "choices": [
                        {
                            "delta": {
                                "content": "Created `demo.py` successfully.",
                            }
                        }
                    ],
                    "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15},
                }

        return _gen()

    monkeypatch.setattr("app.services.llm_router.litellm.acompletion", fake_acompletion)

    resp = await client.post(
        f"/api/sessions/{sess['id']}/chat",
        json={
            "content": "Create demo.py",
            "enabled_tools": ["workspace"],
            "approval_mode": "auto",
        },
    )
    assert resp.status_code == 200
    frames = []
    for chunk in resp.text.split("\n\n"):
        line = chunk.strip()
        if line.startswith("data:"):
            frames.append(json.loads(line[5:].strip()))

    types = [f["type"] for f in frames]
    assert "reasoning" in types
    assert "tool_call" in types
    assert "tool_result" in types
    assert "done" in types
    assert "error" not in types

    # File actually created on disk
    assert (tmp_path / "demo.py").read_text(encoding="utf-8") == "print('codex ok')\n"

    # DeepSeek Reasoner requirement: reasoning_content preserved on assistant tool_calls message in Round 2
    assert len(captured_calls) == 2
    assistant_msgs = [m for m in captured_calls[1] if m.get("role") == "assistant" and m.get("tool_calls")]
    assert len(assistant_msgs) == 1
    assert assistant_msgs[0].get("reasoning_content") == "Let me create demo.py first."
