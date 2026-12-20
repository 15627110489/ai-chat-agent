"""Integration tests for Sessions, SSE streaming chat, reasoning persistence, truncation, and abort."""

from __future__ import annotations

import asyncio
import json

import pytest

from app.services import chat_service, llm_router


def _parse_sse(raw_text: str) -> list[dict]:
    events: list[dict] = []
    for frame in raw_text.split("\n\n"):
        for line in frame.splitlines():
            if line.startswith("data: "):
                events.append(json.loads(line[6:]))
    return events


async def _create_provider_and_session(client) -> tuple[str, str]:
    p_res = await client.post(
        "/api/providers",
        json={
            "name": "DeepSeek",
            "provider_type": "openai_compatible",
            "base_url": "https://api.deepseek.com/v1",
            "api_key": "sk-test-12345678",
            "models": ["deepseek-reasoner"],
        },
    )
    provider_id = p_res.json()["id"]

    s_res = await client.post(
        "/api/sessions",
        json={
            "provider_id": provider_id,
            "model": "deepseek-reasoner",
            "system_prompt": "你是严谨的助手。",
            "temperature": 0.6,
        },
    )
    assert s_res.status_code == 201
    return provider_id, s_res.json()["id"]


async def test_sse_stream_reasoning_delta_auto_title_and_persistence(client, monkeypatch):
    provider_id, session_id = await _create_provider_and_session(client)

    async def fake_acompletion(**kwargs):
        assert kwargs["model"] == "openai/deepseek-reasoner"
        assert kwargs["messages"][0] == {"role": "system", "content": "你是严谨的助手。"}

        async def gen():
            yield {"choices": [{"delta": {"reasoning_content": "先分析问题，"}}]}
            yield {"choices": [{"delta": {"reasoning_content": "再给出结论。"}}]}
            yield {"choices": [{"delta": {"content": "答案是 "}}]}
            yield {"choices": [{"delta": {"content": "42。"}}]}

        return gen()

    monkeypatch.setattr(llm_router.litellm, "acompletion", fake_acompletion)

    long_prompt = "请详细解释一下为什么宇宙的终极答案是42以及它的出处"
    res = await client.post(
        f"/api/sessions/{session_id}/chat",
        json={"content": long_prompt},
    )
    assert res.status_code == 200
    assert "text/event-stream" in res.headers["content-type"]

    events = _parse_sse(res.text)
    types = [e["type"] for e in events]
    assert types == ["reasoning", "reasoning", "delta", "delta", "done"]
    done_event = events[-1]
    assert done_event["session_title"] == long_prompt[:20]

    # Verify DB persistence
    detail_res = await client.get(f"/api/sessions/{session_id}")
    detail = detail_res.json()
    assert detail["title"] == long_prompt[:20]
    assert len(detail["messages"]) == 2
    assert detail["messages"][0]["role"] == "user"
    assert detail["messages"][0]["content"] == long_prompt
    assert detail["messages"][1]["role"] == "assistant"
    assert detail["messages"][1]["reasoning_content"] == "先分析问题，再给出结论。"
    assert detail["messages"][1]["content"] == "答案是 42。"
    assert detail["messages"][1]["provider_id"] == provider_id
    assert detail["messages"][1]["model"] == "deepseek-reasoner"


async def test_truncate_edit_and_regenerate(client, monkeypatch):
    _, session_id = await _create_provider_and_session(client)
    turn_counter = {"n": 0}

    async def fake_acompletion(**kwargs):
        turn_counter["n"] += 1
        reply = f"回复#{turn_counter['n']}"

        async def gen():
            yield {"choices": [{"delta": {"content": reply}}]}

        return gen()

    monkeypatch.setattr(llm_router.litellm, "acompletion", fake_acompletion)

    # Turn 1 & Turn 2
    await client.post(f"/api/sessions/{session_id}/chat", json={"content": "第一问"})
    await client.post(f"/api/sessions/{session_id}/chat", json={"content": "第二问"})

    detail = (await client.get(f"/api/sessions/{session_id}")).json()
    assert len(detail["messages"]) == 4
    first_assistant_id = detail["messages"][1]["id"]
    first_user_id = detail["messages"][0]["id"]

    # Regenerate from first assistant message (drops msg 1, 2, 3 and regenerates reply to 第一问)
    res = await client.post(
        f"/api/sessions/{session_id}/chat",
        json={"truncate_from_message_id": first_assistant_id},
    )
    assert res.status_code == 200
    detail = (await client.get(f"/api/sessions/{session_id}")).json()
    assert len(detail["messages"]) == 2
    assert detail["messages"][0]["content"] == "第一问"
    assert detail["messages"][1]["content"] == "回复#3"

    # Edit first user message and resend
    res = await client.post(
        f"/api/sessions/{session_id}/chat",
        json={"truncate_from_message_id": first_user_id, "content": "修改后的第一问"},
    )
    assert res.status_code == 200
    detail = (await client.get(f"/api/sessions/{session_id}")).json()
    assert len(detail["messages"]) == 2
    assert detail["messages"][0]["content"] == "修改后的第一问"
    assert detail["messages"][1]["content"] == "回复#4"


async def test_partial_persistence_on_stream_cancellation(client, monkeypatch):
    _, session_id = await _create_provider_and_session(client)

    async def slow_stream(**kwargs):
        yield {"type": "reasoning", "content": "思考一半"}
        yield {"type": "delta", "content": "回答一半"}
        raise asyncio.CancelledError()

    monkeypatch.setattr(llm_router, "stream_chat", slow_stream)

    turn = await chat_service.prepare_chat_turn(
        session_id,
        chat_service.ChatRequest(content="触发中断"),
    )

    received: list[str] = []
    with pytest.raises(asyncio.CancelledError):
        async for frame in chat_service.stream_chat_turn(turn):
            received.append(frame)

    assert len(received) == 2
    detail = (await client.get(f"/api/sessions/{session_id}")).json()
    assert len(detail["messages"]) == 2
    assert detail["messages"][1]["reasoning_content"] == "思考一半"
    assert detail["messages"][1]["content"] == "回答一半"


async def test_session_patch_and_delete(client):
    _, session_id = await _create_provider_and_session(client)
    res = await client.patch(f"/api/sessions/{session_id}", json={"title": "重命名会话", "temperature": 1.2})
    assert res.status_code == 200
    assert res.json()["title"] == "重命名会话"
    assert res.json()["temperature"] == 1.2

    res = await client.delete(f"/api/sessions/{session_id}")
    assert res.status_code == 204
    res = await client.get(f"/api/sessions/{session_id}")
    assert res.status_code == 404
