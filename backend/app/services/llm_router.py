"""LiteLLM unified model router, credential resolver, model sync, streaming, and image gen."""

from __future__ import annotations

import os
import time
from typing import Any, AsyncIterator

import httpx
import litellm

DEFAULT_OLLAMA_BASE_URL = "http://localhost:11434"


def resolve_api_key(raw_key: str | None) -> str | None:
    """Resolve api_key, supporting `env:ENV_VAR_NAME` syntax."""
    if not raw_key:
        return None
    cleaned = raw_key.strip()
    if not cleaned:
        return None
    if cleaned.startswith("env:"):
        var_name = cleaned[4:].strip()
        if not var_name:
            raise ValueError("Invalid env: API key reference (missing variable name)")
        value = os.getenv(var_name)
        if not value:
            raise ValueError(f"Environment variable '{var_name}' is not set")
        return value
    return cleaned


def build_litellm_params(
    provider: dict[str, Any],
    model: str,
) -> dict[str, Any]:
    """Map provider configuration + model ID to LiteLLM kwargs."""
    provider_type = provider["provider_type"]
    base_url = (provider.get("base_url") or "").strip()
    api_key = resolve_api_key(provider.get("api_key"))
    model_id = model.strip()

    if not model_id:
        raise ValueError("Model name must not be empty")

    if provider_type == "openai_compatible":
        mapped_model = model_id if model_id.startswith("openai/") else f"openai/{model_id}"
        params: dict[str, Any] = {"model": mapped_model}
        if base_url:
            params["api_base"] = base_url
        if api_key:
            params["api_key"] = api_key
        return params

    if provider_type == "ollama":
        mapped_model = model_id if model_id.startswith("ollama/") else f"ollama/{model_id}"
        params = {
            "model": mapped_model,
            "api_base": base_url or DEFAULT_OLLAMA_BASE_URL,
        }
        if api_key:
            params["api_key"] = api_key
        return params

    if provider_type == "anthropic":
        mapped_model = model_id if model_id.startswith("anthropic/") else f"anthropic/{model_id}"
    elif provider_type == "gemini":
        mapped_model = model_id if model_id.startswith("gemini/") else f"gemini/{model_id}"
    else:  # openai
        mapped_model = model_id

    params = {"model": mapped_model}
    if base_url:
        params["api_base"] = base_url
    if api_key:
        params["api_key"] = api_key
    return params


def _extract_chunk_parts(chunk: Any) -> tuple[str, str, list[Any], dict[str, Any] | None]:
    """Extract (reasoning_delta, content_delta, tool_call_deltas, usage) from a LiteLLM chunk."""
    usage_obj = chunk.get("usage") if isinstance(chunk, dict) else getattr(chunk, "usage", None)
    usage_dict: dict[str, Any] | None = None
    if usage_obj:
        if isinstance(usage_obj, dict):
            usage_dict = {
                "prompt_tokens": usage_obj.get("prompt_tokens", 0),
                "completion_tokens": usage_obj.get("completion_tokens", 0),
                "total_tokens": usage_obj.get("total_tokens", 0),
            }
        else:
            usage_dict = {
                "prompt_tokens": getattr(usage_obj, "prompt_tokens", 0) or 0,
                "completion_tokens": getattr(usage_obj, "completion_tokens", 0) or 0,
                "total_tokens": getattr(usage_obj, "total_tokens", 0) or 0,
            }

    choices = chunk.get("choices") if isinstance(chunk, dict) else getattr(chunk, "choices", None)
    if not choices:
        return "", "", [], usage_dict

    first = choices[0]
    delta = first.get("delta") if isinstance(first, dict) else getattr(first, "delta", None)
    if delta is None:
        return "", "", [], usage_dict

    if isinstance(delta, dict):
        reasoning = delta.get("reasoning_content") or delta.get("reasoning") or ""
        content = delta.get("content") or ""
        tc_deltas = delta.get("tool_calls") or []
    else:
        reasoning = (
            getattr(delta, "reasoning_content", None)
            or getattr(delta, "reasoning", None)
            or ""
        )
        content = getattr(delta, "content", None) or ""
        tc_deltas = getattr(delta, "tool_calls", None) or []

    return (
        str(reasoning) if reasoning else "",
        str(content) if content else "",
        list(tc_deltas),
        usage_dict,
    )


async def stream_chat(
    provider: dict[str, Any],
    model: str,
    messages: list[dict[str, Any]],
    temperature: float = 0.7,
    tools: list[dict[str, Any]] | None = None,
    reasoning_effort: str | None = None,
) -> AsyncIterator[dict[str, Any]]:
    """Stream reasoning, content, tool_call_deltas, and usage from LiteLLM."""
    params = build_litellm_params(provider, model)
    kwargs: dict[str, Any] = {
        **params,
        "messages": messages,
        "temperature": temperature,
        "stream": True,
    }
    if tools:
        kwargs["tools"] = tools
        kwargs["tool_choice"] = "auto"
    if provider["provider_type"] in ("openai", "openai_compatible"):
        kwargs["stream_options"] = {"include_usage": True}
    if reasoning_effort in ("low", "medium", "high") and provider["provider_type"] == "openai":
        kwargs["reasoning_effort"] = reasoning_effort

    response = await litellm.acompletion(**kwargs)
    tool_calls_acc: dict[int, dict[str, Any]] = {}
    last_usage: dict[str, Any] | None = None

    async for chunk in response:
        reasoning_delta, content_delta, tc_deltas, usage_dict = _extract_chunk_parts(chunk)
        if usage_dict:
            last_usage = usage_dict
        if reasoning_delta:
            yield {"type": "reasoning", "content": reasoning_delta}
        if content_delta:
            yield {"type": "delta", "content": content_delta}
        for tc in tc_deltas:
            if isinstance(tc, dict):
                idx = int(tc.get("index", 0))
                tc_id = tc.get("id")
                fn = tc.get("function") or {}
                fn_name = fn.get("name")
                fn_args = fn.get("arguments")
            else:
                idx = int(getattr(tc, "index", 0) or 0)
                tc_id = getattr(tc, "id", None)
                fn = getattr(tc, "function", None)
                fn_name = getattr(fn, "name", None) if fn else None
                fn_args = getattr(fn, "arguments", None) if fn else None

            entry = tool_calls_acc.setdefault(
                idx,
                {"id": f"call_{idx}", "type": "function", "function": {"name": "", "arguments": ""}},
            )
            if tc_id:
                entry["id"] = tc_id
            if fn_name:
                entry["function"]["name"] += fn_name
            if fn_args:
                entry["function"]["arguments"] += fn_args

    if tool_calls_acc:
        ordered = [tool_calls_acc[i] for i in sorted(tool_calls_acc.keys())]
        yield {"type": "tool_calls_complete", "tool_calls": ordered}

    if last_usage:
        yield {"type": "usage", "usage": last_usage}


async def test_provider_connection(
    provider: dict[str, Any],
    model: str,
) -> dict[str, Any]:
    """Test connectivity for a provider/model pair and measure latency in ms."""
    if provider.get("provider_type") == "codex_sdk":
        from app.services.codex_sdk_service import test_codex_connection

        return await test_codex_connection(provider, model)

    start = time.perf_counter()
    try:
        params = build_litellm_params(provider, model)
        await litellm.acompletion(
            **params,
            messages=[{"role": "user", "content": "ping"}],
            max_tokens=1,
            stream=False,
            timeout=20,
        )
        latency_ms = max(1, int((time.perf_counter() - start) * 1000))
        return {
            "ok": True,
            "latency_ms": latency_ms,
            "model": model,
            "error": None,
        }
    except Exception as exc:
        latency_ms = max(0, int((time.perf_counter() - start) * 1000))
        return {
            "ok": False,
            "latency_ms": latency_ms,
            "model": model,
            "error": str(exc),
        }


async def fetch_provider_models(provider: dict[str, Any]) -> list[str]:
    """Auto-discover available models from Ollama (/api/tags), Codex SDK, or OpenAI-compatible (/models)."""
    provider_type = provider["provider_type"]
    if provider_type == "codex_sdk":
        from app.services.codex_sdk_service import list_codex_models

        return await list_codex_models(provider)

    base_url = (provider.get("base_url") or "").strip().rstrip("/")
    api_key = resolve_api_key(provider.get("api_key"))

    async with httpx.AsyncClient(timeout=15) as client:
        if provider_type == "ollama":
            url = f"{base_url or DEFAULT_OLLAMA_BASE_URL}/api/tags"
            res = await client.get(url)
            res.raise_for_status()
            data = res.json()
            return sorted({m["name"] for m in data.get("models", []) if m.get("name")})

        if provider_type == "anthropic":
            url = f"{base_url or 'https://api.anthropic.com/v1'}/models"
            headers = {"x-api-key": api_key or "", "anthropic-version": "2023-06-01"}
            res = await client.get(url, headers=headers)
            res.raise_for_status()
            data = res.json()
            return sorted({m["id"] for m in data.get("data", []) if m.get("id")})

        if provider_type == "gemini":
            url = f"{base_url or 'https://generativelanguage.googleapis.com/v1beta'}/models"
            res = await client.get(url, params={"key": api_key or ""})
            res.raise_for_status()
            data = res.json()
            models: list[str] = []
            for m in data.get("models", []):
                name = m.get("name", "")
                if name.startswith("models/"):
                    name = name[len("models/") :]
                if name:
                    models.append(name)
            return sorted(set(models))

        # openai & openai_compatible
        root = base_url or "https://api.openai.com/v1"
        url = f"{root}/models" if not root.endswith("/models") else root
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        res = await client.get(url, headers=headers)
        res.raise_for_status()
        data = res.json()
        return sorted({m["id"] for m in data.get("data", []) if m.get("id")})


async def generate_image(
    provider: dict[str, Any],
    model: str,
    prompt: str,
    size: str = "1024x1024",
) -> dict[str, Any]:
    """Generate an image via LiteLLM image generation API."""
    params = build_litellm_params(provider, model)
    res = await litellm.aimage_generation(
        **params,
        prompt=prompt,
        size=size,
        n=1,
    )
    data = res.data[0] if hasattr(res, "data") else res["data"][0]
    url = getattr(data, "url", None) or (data.get("url") if isinstance(data, dict) else None)
    b64 = getattr(data, "b64_json", None) or (
        data.get("b64_json") if isinstance(data, dict) else None
    )
    revised = getattr(data, "revised_prompt", None) or (
        data.get("revised_prompt") if isinstance(data, dict) else None
    )
    if not url and b64:
        url = f"data:image/png;base64,{b64}"
    if not url:
        raise RuntimeError("Provider returned neither image URL nor base64 payload")
    return {"url": url, "revised_prompt": revised}
