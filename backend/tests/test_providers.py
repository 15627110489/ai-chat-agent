"""Unit and integration tests for Provider CRUD, masking, env: resolution, and connectivity."""

from __future__ import annotations

from unittest.mock import AsyncMock

import pytest

from app.services import llm_router


async def test_provider_crud_masking_and_blank_key_preserve(client):
    # Create provider with raw API key
    res = await client.post(
        "/api/providers",
        json={
            "name": "DeepSeek",
            "provider_type": "openai_compatible",
            "base_url": "https://api.deepseek.com/v1",
            "api_key": "sk-1234567890abcd",
            "models": ["deepseek-chat", "deepseek-reasoner"],
            "supports_tools": True,
            "is_enabled": True,
        },
    )
    assert res.status_code == 201
    created = res.json()
    provider_id = created["id"]
    assert created["api_key"] == "sk-****abcd"
    assert created["has_api_key"] is True
    assert created["models"] == ["deepseek-chat", "deepseek-reasoner"]

    # List providers must mask key
    res = await client.get("/api/providers")
    assert res.status_code == 200
    items = res.json()
    assert len(items) == 1
    assert items[0]["api_key"] == "sk-****abcd"

    # Update provider with empty api_key -> MUST preserve existing key
    res = await client.put(
        f"/api/providers/{provider_id}",
        json={"name": "DeepSeek Pro", "api_key": ""},
    )
    assert res.status_code == 200
    updated = res.json()
    assert updated["name"] == "DeepSeek Pro"
    assert updated["api_key"] == "sk-****abcd"
    assert updated["has_api_key"] is True

    # Delete provider
    res = await client.delete(f"/api/providers/{provider_id}")
    assert res.status_code == 204

    res = await client.get("/api/providers")
    assert res.json() == []


def test_litellm_model_mapping_and_env_resolution(monkeypatch):
    monkeypatch.setenv("MY_DEEPSEEK_KEY", "sk-env-secret-9999")

    # openai_compatible adds openai/ prefix
    params = llm_router.build_litellm_params(
        {
            "provider_type": "openai_compatible",
            "base_url": "https://api.deepseek.com/v1",
            "api_key": "env:MY_DEEPSEEK_KEY",
        },
        "deepseek-chat",
    )
    assert params["model"] == "openai/deepseek-chat"
    assert params["api_base"] == "https://api.deepseek.com/v1"
    assert params["api_key"] == "sk-env-secret-9999"

    # ollama adds ollama/ prefix and default api_base
    ollama_params = llm_router.build_litellm_params(
        {"provider_type": "ollama", "base_url": "", "api_key": ""},
        "qwen2.5:7b",
    )
    assert ollama_params["model"] == "ollama/qwen2.5:7b"
    assert ollama_params["api_base"] == "http://localhost:11434"

    # missing env var raises descriptive error
    monkeypatch.delenv("MISSING_KEY_VAR", raising=False)
    with pytest.raises(ValueError, match="MISSING_KEY_VAR"):
        llm_router.resolve_api_key("env:MISSING_KEY_VAR")


async def test_provider_connectivity_test_success_and_failure(client, monkeypatch):
    res = await client.post(
        "/api/providers",
        json={
            "name": "Local Ollama",
            "provider_type": "ollama",
            "base_url": "",
            "api_key": "",
            "models": ["llama3.2"],
        },
    )
    provider_id = res.json()["id"]

    # Mock success
    mock_acompletion = AsyncMock(return_value={"id": "cmpl-1"})
    monkeypatch.setattr(llm_router.litellm, "acompletion", mock_acompletion)

    res = await client.post(f"/api/providers/{provider_id}/test", json={"model": "llama3.2"})
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is True
    assert body["latency_ms"] >= 1
    assert body["model"] == "llama3.2"
    assert body["error"] is None
    mock_acompletion.assert_awaited_once()
    call_kwargs = mock_acompletion.call_args.kwargs
    assert call_kwargs["model"] == "ollama/llama3.2"
    assert call_kwargs["api_base"] == "http://localhost:11434"

    # Mock failure
    monkeypatch.setattr(
        llm_router.litellm,
        "acompletion",
        AsyncMock(side_effect=RuntimeError("Connection refused")),
    )
    res = await client.post(f"/api/providers/{provider_id}/test", json={})
    assert res.status_code == 200
    body = res.json()
    assert body["ok"] is False
    assert "Connection refused" in body["error"]
