"""Integration tests covering M1-M4: branching, attachments, projects, RAG, memory, tool loop, plugins, stats."""

from __future__ import annotations

import json

from app.services import llm_router


def _parse_sse(raw_text: str) -> list[dict]:
    events: list[dict] = []
    for frame in raw_text.split("\n\n"):
        for line in frame.splitlines():
            if line.startswith("data: "):
                events.append(json.loads(line[6:]))
    return events


async def _setup_provider(client) -> str:
    res = await client.post(
        "/api/providers",
        json={
            "name": "OpenAI",
            "provider_type": "openai",
            "api_key": "sk-test-parity-1234",
            "models": ["gpt-4o"],
            "supports_tools": True,
        },
    )
    assert res.status_code == 201
    return res.json()["id"]


async def test_tree_branching_and_session_pin_archive_export(client, monkeypatch):
    provider_id = await _setup_provider(client)
    s_res = await client.post(
        "/api/sessions",
        json={"provider_id": provider_id, "model": "gpt-4o"},
    )
    session_id = s_res.json()["id"]

    counter = {"n": 0}

    async def fake_acompletion(**kwargs):
        counter["n"] += 1
        text = f"版本{counter['n']}"

        async def gen():
            yield {"choices": [{"delta": {"content": text}}], "usage": {"prompt_tokens": 10, "completion_tokens": 5, "total_tokens": 15}}

        return gen()

    monkeypatch.setattr(llm_router.litellm, "acompletion", fake_acompletion)

    # First turn
    res = await client.post(f"/api/sessions/{session_id}/chat", json={"content": "你好"})
    assert res.status_code == 200
    done1 = _parse_sse(res.text)[-1]
    user_msg_id = done1["user_message_id"]

    # Regenerate in branch_mode=True under same user_msg_id -> keeps BOTH assistant versions!
    res = await client.post(
        f"/api/sessions/{session_id}/chat",
        json={"branch_mode": True, "parent_message_id": user_msg_id},
    )
    assert res.status_code == 200

    detail = (await client.get(f"/api/sessions/{session_id}")).json()
    assert len(detail["messages"]) == 3  # 1 user + 2 sibling assistant branches
    siblings = [m for m in detail["messages"] if m["parent_id"] == user_msg_id]
    assert len(siblings) == 2
    assert {s["content"] for s in siblings} == {"版本1", "版本2"}

    # Pin & export markdown
    patch_res = await client.patch(f"/api/sessions/{session_id}", json={"is_pinned": True})
    assert patch_res.json()["is_pinned"] is True

    exp_res = await client.get(f"/api/sessions/{session_id}/export?format=markdown")
    assert exp_res.status_code == 200
    assert "版本1" in exp_res.text

    # Usage telemetry reflects both turns
    stats = (await client.get("/api/stats/usage")).json()
    assert stats["assistant_messages"] == 2
    assert stats["total_tokens"] == 30


async def test_project_rag_memory_and_attachments(client, monkeypatch):
    provider_id = await _setup_provider(client)

    # Create project
    proj = (
        await client.post(
            "/api/projects",
            json={"name": "研发项目", "system_prompt": "严格按项目文档回答"},
        )
    ).json()

    # Upload project knowledge document
    att = (
        await client.post(
            "/api/attachments",
            data={"project_id": proj["id"]},
            files={"file": ("spec.md", b"Secret codename is Apollo-99.", "text/markdown")},
        )
    ).json()
    assert "Apollo-99" in att["extracted_text"]

    # Add persistent memory
    mem = (
        await client.post(
            "/api/memories",
            json={"content": "用户偏好使用中文和 TypeScript", "category": "preference"},
        )
    ).json()
    assert mem["is_enabled"] is True

    # Create session inside project
    sess = (
        await client.post(
            "/api/sessions",
            json={"provider_id": provider_id, "model": "gpt-4o", "project_id": proj["id"]},
        )
    ).json()

    captured_messages = []

    async def fake_acompletion(**kwargs):
        captured_messages.extend(kwargs["messages"])

        async def gen():
            yield {"choices": [{"delta": {"content": "代号是 Apollo-99"}}]}

        return gen()

    monkeypatch.setattr(llm_router.litellm, "acompletion", fake_acompletion)

    res = await client.post(
        f"/api/sessions/{sess['id']}/chat",
        json={"content": "Apollo codename 是什么？"},
    )
    assert res.status_code == 200
    sys_msg = captured_messages[0]["content"]
    assert "严格按项目文档回答" in sys_msg
    assert "TypeScript" in sys_msg
    assert "Apollo-99" in sys_msg


async def test_multi_step_tool_loop_local_python_and_openapi_plugin(client, monkeypatch):
    provider_id = await _setup_provider(client)

    # Register local_python plugin
    lp = (
        await client.post(
            "/api/plugins",
            json={"name": "Local Tools", "plugin_type": "local_python", "config": {}, "is_enabled": True},
        )
    ).json()

    inspect_res = (await client.post(f"/api/plugins/{lp['id']}/inspect")).json()
    tool_names = [t["name"] for t in inspect_res["tools"]]
    assert "safe_calculate" in tool_names
    assert "get_current_time" in tool_names

    # Register OpenAPI Action plugin & inspect
    oa = (
        await client.post(
            "/api/plugins",
            json={
                "name": "Weather",
                "plugin_type": "openapi",
                "config": {
                    "schema": {
                        "openapi": "3.0.0",
                        "servers": [{"url": "https://api.example.com"}],
                        "paths": {
                            "/weather": {
                                "get": {
                                    "operationId": "getWeather",
                                    "summary": "Get weather",
                                    "parameters": [{"name": "city", "in": "query", "required": True}],
                                }
                            }
                        },
                    }
                },
            },
        )
    ).json()
    oa_tools = (await client.post(f"/api/plugins/{oa['id']}/inspect")).json()["tools"]
    assert oa_tools[0]["name"] == "weather_getWeather"

    # Test 2-round tool calling loop using safe_calculate
    sess = (
        await client.post("/api/sessions", json={"provider_id": provider_id, "model": "gpt-4o"})
    ).json()

    call_round = {"n": 0}

    async def fake_acompletion(**kwargs):
        call_round["n"] += 1
        if call_round["n"] == 1:
            async def gen1():
                yield {
                    "choices": [
                        {
                            "delta": {
                                "tool_calls": [
                                    {
                                        "index": 0,
                                        "id": "call_calc_1",
                                        "function": {
                                            "name": "safe_calculate",
                                            "arguments": '{"expression": "(12 * 5) + 7"}',
                                        },
                                    }
                                ]
                            }
                        }
                    ]
                }

            return gen1()
        else:
            # Verify tool output was passed back to LLM
            tool_msgs = [m for m in kwargs["messages"] if m.get("role") == "tool"]
            assert len(tool_msgs) == 1
            assert "67.0" in tool_msgs[0]["content"]

            async def gen2():
                yield {"choices": [{"delta": {"content": "计算结果是 67。"}}]}

            return gen2()

    monkeypatch.setattr(llm_router.litellm, "acompletion", fake_acompletion)

    res = await client.post(
        f"/api/sessions/{sess['id']}/chat",
        json={"content": "算一下 (12*5)+7", "enabled_tools": ["plugins"]},
    )
    assert res.status_code == 200
    events = _parse_sse(res.text)
    types = [e["type"] for e in events]
    assert "tool_call" in types
    assert "tool_result" in types
    assert "delta" in types
    assert types[-1] == "done"
