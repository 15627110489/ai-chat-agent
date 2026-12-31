"""Tests for native Codex SDK (`codex app-server` v2) provider, streaming, HITL approvals, compact & fork."""

from __future__ import annotations

import asyncio
import json
from typing import Any

import pytest

from app.services import codex_sdk_service


def _parse_sse_events(text: str) -> list[dict[str, Any]]:
    events: list[dict[str, Any]] = []
    for frame in text.split("\n\n"):
        for line in frame.splitlines():
            stripped = line.strip()
            if stripped.startswith("data:"):
                payload = stripped[5:].strip()
                if payload:
                    events.append(json.loads(payload))
    return events


class FakeCodexClient:
    """In-memory fake of CodexAppServerClient for deterministic tests."""

    def __init__(self, script: list[dict[str, Any]] | None = None) -> None:
        self.script = list(script or [])
        self.events: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self.requests: list[tuple[str, dict[str, Any]]] = []
        self.responses: list[tuple[Any, dict[str, Any]]] = []
        self.error_responses: list[tuple[Any, int, str]] = []
        self.closed = False

    async def __aenter__(self) -> FakeCodexClient:
        await self.start()
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        await self.close()

    async def start(self) -> None:
        pass

    async def initialize(self) -> dict[str, Any]:
        self.requests.append(("initialize", {}))
        return {
            "userAgent": "ai-chat-agent/0.163.0 (Windows; x86_64)",
            "platformOs": "windows",
        }

    async def request(
        self, method: str, params: dict[str, Any] | None = None, timeout: float = 30.0
    ) -> Any:
        p = dict(params or {})
        self.requests.append((method, p))
        if method == "account/read":
            return {
                "account": {
                    "type": "chatgpt",
                    "email": "redacted@example.invalid",
                    "planType": "plus",
                }
            }
        if method == "model/list":
            return {
                "data": [
                    {"id": "gpt-6.1-sol", "model": "gpt-6.1-sol", "hidden": False},
                    {"id": "gpt-6.1-terra", "model": "gpt-6.1-terra", "hidden": False},
                    {"id": "internal-hidden", "model": "internal-hidden", "hidden": True},
                ]
            }
        if method == "config/read":
            return {"config": {"model_provider": "custom"}}
        if method == "thread/start":
            return {"thread": {"id": "thr_new_123"}}
        if method == "thread/resume":
            return {"thread": {"id": p["threadId"]}}
        if method == "thread/fork":
            return {"thread": {"id": f"{p['threadId']}_fork"}}
        if method == "thread/compact/start":
            await self.events.put({"_kind": "notification", "method": "thread/compacted", "params": {}})
            return {}
        if method == "turn/start":
            for evt in self.script:
                await self.events.put(evt)
            return {"turn": {"id": "turn_001"}}
        if method == "turn/interrupt":
            return {}
        return {}

    async def notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        pass

    async def respond(self, req_id: Any, result: dict[str, Any]) -> None:
        self.responses.append((req_id, result))

    async def respond_error(self, req_id: Any, code: int, message: str) -> None:
        self.error_responses.append((req_id, code, message))

    async def close(self) -> None:
        self.closed = True


async def test_codex_status_enable_and_provider_routes(client, monkeypatch):
    monkeypatch.setattr(codex_sdk_service, "resolve_codex_binary", lambda: "C:\\fake\\codex.exe")
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: FakeCodexClient())

    # 1. Status must redact email and filter hidden models
    res = await client.get("/api/codex/status")
    assert res.status_code == 200
    status = res.json()
    assert status["available"] is True
    assert status["version"] == "0.163.0"
    assert status["authenticated"] is True
    assert status["account_type"] == "chatgpt"
    assert status["plan_type"] == "plus"
    assert status["models"] == ["gpt-6.1-sol", "gpt-6.1-terra"]
    assert "redacted@example.invalid" not in res.text

    # 2. Enable is idempotent
    res1 = await client.post("/api/codex/enable")
    assert res1.status_code == 200
    p1 = res1.json()
    assert p1["provider_type"] == "codex_sdk"
    assert p1["models"] == ["gpt-6.1-sol", "gpt-6.1-terra"]

    res2 = await client.post("/api/codex/enable")
    assert res2.status_code == 200
    assert res2.json()["id"] == p1["id"]

    # 3. fetch-models & test endpoints delegate to codex_sdk_service
    fetch_res = await client.post(f"/api/providers/{p1['id']}/fetch-models")
    assert fetch_res.status_code == 200
    assert fetch_res.json()["models"] == ["gpt-6.1-sol", "gpt-6.1-terra"]

    test_res = await client.post(f"/api/providers/{p1['id']}/test", json={"model": "gpt-6.1-sol"})
    assert test_res.status_code == 200
    assert test_res.json()["ok"] is True


async def test_codex_sdk_streaming_resume_compact_and_fork(client, monkeypatch):
    monkeypatch.setattr(codex_sdk_service, "resolve_codex_binary", lambda: "C:\\fake\\codex.exe")

    clients_created: list[FakeCodexClient] = []

    def make_client(_p=None):
        c = FakeCodexClient(
            script=[
                {
                    "_kind": "notification",
                    "method": "item/reasoning/summaryTextDelta",
                    "params": {"delta": "Thinking carefully..."},
                },
                {
                    "_kind": "notification",
                    "method": "item/started",
                    "params": {
                        "item": {
                            "id": "cmd_1",
                            "type": "commandExecution",
                            "command": "git status",
                            "cwd": ".",
                        }
                    },
                },
                {
                    "_kind": "server_request",
                    "id": 99,
                    "method": "item/commandExecution/requestApproval",
                    "params": {
                        "itemId": "cmd_1",
                        "command": "git status",
                        "cwd": ".",
                        "reason": "Inspect repo",
                    },
                },
                {
                    "_kind": "notification",
                    "method": "item/completed",
                    "params": {
                        "item": {
                            "id": "cmd_1",
                            "type": "commandExecution",
                            "command": "git status",
                            "exitCode": 0,
                            "aggregatedOutput": "clean",
                            "status": "completed",
                        }
                    },
                },
                {
                    "_kind": "notification",
                    "method": "item/agentMessage/delta",
                    "params": {"delta": "Repo is clean."},
                },
                {
                    "_kind": "notification",
                    "method": "thread/tokenUsage/updated",
                    "params": {
                        "tokenUsage": {
                            "last": {
                                "inputTokens": 120,
                                "outputTokens": 30,
                                "totalTokens": 150,
                                "cachedInputTokens": 20,
                                "reasoningOutputTokens": 10,
                            }
                        }
                    },
                },
                {
                    "_kind": "notification",
                    "method": "turn/completed",
                    "params": {"turn": {"id": "turn_001", "status": "completed"}},
                },
            ]
        )
        clients_created.append(c)
        return c

    monkeypatch.setattr(codex_sdk_service, "create_codex_client", make_client)

    # Enable provider & create session
    prov = (await client.post("/api/codex/enable")).json()
    sess = (
        await client.post(
            "/api/sessions",
            json={"provider_id": prov["id"], "model": "gpt-6.1-sol"},
        )
    ).json()
    sid = sess["id"]

    # Turn 1: should call thread/start, pause on HITL approval, accept, and finish cleanly
    from app.services.chat_service import PENDING_CONFIRMATIONS

    async def approve_when_pending():
        for _ in range(100):
            if "cmd_1" in PENDING_CONFIRMATIONS:
                await client.post(
                    f"/api/sessions/{sid}/tools/cmd_1/confirm",
                    json={"approved": True},
                )
                return
            await asyncio.sleep(0.01)
        raise AssertionError("HITL confirmation was never requested")

    approver = asyncio.create_task(approve_when_pending())
    async with client.stream(
        "POST",
        f"/api/sessions/{sid}/chat",
        json={"content": "Check git status", "approval_mode": "ask"},
    ) as resp:
        assert resp.status_code == 200
        body = (await resp.aread()).decode("utf-8")
    await approver

    events = _parse_sse_events(body)
    types = [e["type"] for e in events]
    assert "reasoning" in types
    assert "tool_call" in types
    assert "tool_confirm_required" in types
    assert "tool_result" in types
    assert "delta" in types
    assert "done" in types

    done_evt = next(e for e in events if e["type"] == "done")
    assert done_evt["codex_thread_id"] == "thr_new_123"
    assert done_evt["usage"]["total_tokens"] == 150

    # Verify JSON-RPC approval reply sent back to Codex app-server
    turn1_client = next(c for c in clients_created if c.responses)
    assert turn1_client.responses == [(99, {"decision": "accept"})]

    # Session now has codex_thread_id persisted
    loaded = (await client.get(f"/api/sessions/{sid}")).json()
    assert loaded["codex_thread_id"] == "thr_new_123"
    assert loaded["messages"][-1]["content"] == "Repo is clean."
    assert loaded["messages"][-1]["reasoning_content"] == "Thinking carefully..."
    assert len(loaded["messages"][-1]["tool_calls"]) == 1

    # Turn 2: should reuse thread via thread/resume (no HITL request in auto turn)
    turn2_client = FakeCodexClient(
        script=[
            {
                "_kind": "notification",
                "method": "item/agentMessage/delta",
                "params": {"delta": "You're welcome!"},
            },
            {
                "_kind": "notification",
                "method": "turn/completed",
                "params": {"turn": {"id": "turn_002", "status": "completed"}},
            },
        ]
    )
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: turn2_client)
    async with client.stream(
        "POST",
        f"/api/sessions/{sid}/chat",
        json={"content": "Thanks", "approval_mode": "auto"},
    ) as resp:
        assert resp.status_code == 200
        body2 = (await resp.aread()).decode("utf-8")
    req_methods = [m for m, _ in turn2_client.requests]
    assert "thread/resume" in req_methods
    assert "thread/start" not in req_methods
    assert "done" in [e["type"] for e in _parse_sse_events(body2)]

    # Compact calls thread/compact/start
    compact_client = FakeCodexClient()
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: compact_client)
    compact_res = await client.post(f"/api/sessions/{sid}/compact")
    assert compact_res.status_code == 200
    assert compact_res.json()["compacted"] is True
    assert any(m == "thread/compact/start" for m, _ in compact_client.requests)

    # Fork calls thread/fork and persists new forked thread id
    fork_client = FakeCodexClient()
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: fork_client)
    fork_res = await client.post(f"/api/sessions/{sid}/fork")
    assert fork_res.status_code == 201
    forked = fork_res.json()
    assert forked["codex_thread_id"] == "thr_new_123_fork"


async def test_codex_custom_provider_cli_args_and_thread_start(client, monkeypatch):
    monkeypatch.setattr(codex_sdk_service, "resolve_codex_binary", lambda: "C:\\fake\\codex.exe")
    monkeypatch.setenv("TEST_DS_CODEX_KEY", "sk-ds-test-9999")

    custom_prov = {
        "name": "DeepSeek",
        "provider_type": "codex_sdk",
        "base_url": "https://api.deepseek.com/v1/",
        "api_key": "env:TEST_DS_CODEX_KEY",
    }
    args, env, provider_id = codex_sdk_service.build_codex_cli_args(custom_prov)
    assert provider_id == "custom"
    assert 'model_provider="custom"' in args
    assert "disable_response_storage=true" in args
    assert 'model_providers.custom.name="DeepSeek"' in args
    assert 'model_providers.custom.base_url="https://api.deepseek.com/v1"' in args
    assert 'model_providers.custom.wire_api="responses"' in args
    assert "model_providers.custom.requires_openai_auth=false" in args
    assert 'model_providers.custom.env_key="CODEX_CUSTOM_API_KEY"' in args
    assert env["CODEX_CUSTOM_API_KEY"] == "sk-ds-test-9999"

    # test_codex_connection checks custom config/read
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: FakeCodexClient())
    test_res = await codex_sdk_service.test_codex_connection(custom_prov, "deepseek-flash")
    assert test_res["ok"] is True

    # Create provider + session and verify modelProvider="custom" sent on thread/start & thread/resume
    prov = (
        await client.post(
            "/api/providers",
            json={
                "name": "DeepSeek",
                "provider_type": "codex_sdk",
                "base_url": "https://api.deepseek.com/v1",
                "api_key": "env:TEST_DS_CODEX_KEY",
                "models": ["deepseek-flash"],
                "supports_tools": True,
                "is_enabled": True,
            },
        )
    ).json()
    sess = (
        await client.post(
            "/api/sessions",
            json={"provider_id": prov["id"], "model": "deepseek-flash"},
        )
    ).json()
    sid = sess["id"]

    t1 = FakeCodexClient(
        script=[
            {"_kind": "notification", "method": "item/agentMessage/delta", "params": {"delta": "OK"}},
            {"_kind": "notification", "method": "turn/completed", "params": {"turn": {"id": "t1", "status": "completed"}}},
        ]
    )
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: t1)
    async with client.stream("POST", f"/api/sessions/{sid}/chat", json={"content": "hi"}) as resp:
        assert resp.status_code == 200
        await resp.aread()
    start_call = next(p for m, p in t1.requests if m == "thread/start")
    assert start_call["modelProvider"] == "custom"

    t2 = FakeCodexClient(
        script=[
            {"_kind": "notification", "method": "item/agentMessage/delta", "params": {"delta": "YES"}},
            {"_kind": "notification", "method": "turn/completed", "params": {"turn": {"id": "t2", "status": "completed"}}},
        ]
    )
    monkeypatch.setattr(codex_sdk_service, "create_codex_client", lambda _p=None: t2)
    async with client.stream("POST", f"/api/sessions/{sid}/chat", json={"content": "again"}) as resp:
        assert resp.status_code == 200
        await resp.aread()
    resume_call = next(p for m, p in t2.requests if m == "thread/resume")
    assert resume_call["modelProvider"] == "custom"
