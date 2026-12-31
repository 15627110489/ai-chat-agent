"""Official Codex SDK / `codex app-server` v2 JSON-RPC 2.0 runtime bridge."""

from __future__ import annotations

import asyncio
import contextlib
import json
import os
import re
import shutil
import sys
import time
from pathlib import Path
from typing import Any, AsyncIterator, Awaitable, Callable

from app.db import get_db, utc_now_iso
from app.plugins.workspace_tools import DEFAULT_WORKSPACE_ROOT

STREAM_READER_LIMIT = 8 * 1024 * 1024  # 8 MiB for large diffs / command outputs
VERSION_RE = re.compile(r"(\d+\.\d+\.\d+)")

TOOL_ITEM_TYPES = {
    "commandExecution",
    "fileChange",
    "mcpToolCall",
    "dynamicToolCall",
    "webSearch",
    "imageView",
    "collabAgentToolCall",
    "imageGeneration",
}

APPROVAL_REQUEST_METHODS = {
    "item/commandExecution/requestApproval",
    "item/fileChange/requestApproval",
    "item/permissions/requestApproval",
    "applyPatchApproval",
    "execCommandApproval",
}


def resolve_codex_binary() -> str | None:
    """Locate the native Codex CLI binary, preferring codex.exe directly on Windows."""
    override = (os.getenv("CODEX_BINARY_PATH") or "").strip()
    if override and Path(override).exists():
        return override

    if sys.platform == "win32":
        codex_cmd = shutil.which("codex.cmd")
        if codex_cmd:
            base_dir = Path(codex_cmd).resolve().parent
            candidates = (
                base_dir
                / "node_modules"
                / "@openai"
                / "codex"
                / "node_modules"
                / "@openai"
                / "codex-win32-x64"
                / "vendor"
                / "x86_64-pc-windows-msvc"
                / "bin"
                / "codex.exe",
                base_dir
                / "node_modules"
                / "@openai"
                / "codex"
                / "node_modules"
                / "@openai"
                / "codex-win32-arm64"
                / "vendor"
                / "aarch64-pc-windows-msvc"
                / "bin"
                / "codex.exe",
            )
            for candidate in candidates:
                if candidate.exists():
                    return str(candidate)

        for name in ("codex.exe", "codex", "codex.cmd"):
            found = shutil.which(name)
            if found:
                return found
        return None

    return shutil.which("codex")


def build_codex_env(provider: dict[str, Any] | None = None) -> dict[str, str]:
    """Build subprocess environment overrides for optional provider API key / base URL."""
    env = dict(os.environ)
    if not provider:
        return env

    from app.services.llm_router import resolve_api_key

    raw_key = (provider.get("api_key") or "").strip()
    if raw_key:
        resolved = resolve_api_key(raw_key)
        if resolved:
            env["OPENAI_API_KEY"] = resolved

    base_url = (provider.get("base_url") or "").strip()
    if base_url:
        env["OPENAI_BASE_URL"] = base_url

    return env


def map_approval_and_sandbox(approval_mode: str | None) -> tuple[str, str]:
    """Map UI approval_mode to Codex v2 (approvalPolicy, sandbox)."""
    mode = (approval_mode or "ask").strip().lower()
    if mode == "read_only":
        return ("never", "read-only")
    if mode == "auto":
        return ("never", "workspace-write")
    return ("on-request", "workspace-write")


def build_codex_cli_args(
    provider: dict[str, Any] | None = None,
) -> tuple[list[str], dict[str, str], str | None]:
    """Build runtime `-c` overrides, env dict, and modelProvider ID for custom endpoints (e.g. DeepSeek)."""
    base_url = ((provider or {}).get("base_url") or "").strip().rstrip("/")
    if not base_url:
        return [], build_codex_env(provider), None

    from app.services.llm_router import resolve_api_key

    env = dict(os.environ)
    raw_key = ((provider or {}).get("api_key") or "").strip()
    if raw_key:
        resolved = resolve_api_key(raw_key)
        if resolved:
            env["CODEX_CUSTOM_API_KEY"] = resolved
            env["OPENAI_API_KEY"] = resolved

    prov_name = ((provider or {}).get("name") or "custom").strip() or "custom"
    extra_args = [
        "-c", 'model_provider="custom"',
        "-c", "disable_response_storage=true",
        "-c", f"model_providers.custom.name={json.dumps(prov_name)}",
        "-c", f"model_providers.custom.base_url={json.dumps(base_url)}",
        "-c", 'model_providers.custom.wire_api="responses"',
        "-c", "model_providers.custom.requires_openai_auth=false",
        "-c", 'model_providers.custom.env_key="CODEX_CUSTOM_API_KEY"',
    ]
    return extra_args, env, "custom"


class CodexAppServerClient:
    """Async JSON-RPC 2.0 client over `codex app-server --listen stdio://`."""

    def __init__(
        self,
        binary_path: str | None = None,
        env_overrides: dict[str, str] | None = None,
        extra_args: list[str] | None = None,
    ) -> None:
        self.binary_path = binary_path or resolve_codex_binary()
        self.env_overrides = env_overrides
        self.extra_args = list(extra_args or [])
        self.process: asyncio.subprocess.Process | None = None
        self.events: asyncio.Queue[dict[str, Any]] = asyncio.Queue()
        self._pending: dict[int, asyncio.Future[Any]] = {}
        self._next_id = 1
        self._reader_task: asyncio.Task[None] | None = None
        self._write_lock = asyncio.Lock()
        self._closed = False

    async def __aenter__(self) -> CodexAppServerClient:
        await self.start()
        return self

    async def __aexit__(self, exc_type, exc, tb) -> None:
        await self.close()

    async def start(self) -> None:
        if not self.binary_path:
            raise FileNotFoundError("Codex CLI binary not found on PATH or CODEX_BINARY_PATH")
        self.process = await asyncio.create_subprocess_exec(
            self.binary_path,
            "app-server",
            "--listen",
            "stdio://",
            *self.extra_args,
            stdin=asyncio.subprocess.PIPE,
            stdout=asyncio.subprocess.PIPE,
            stderr=asyncio.subprocess.PIPE,
            env=self.env_overrides,
            limit=STREAM_READER_LIMIT,
        )
        self._reader_task = asyncio.create_task(self._reader_loop())

    async def _reader_loop(self) -> None:
        assert self.process is not None and self.process.stdout is not None
        try:
            while True:
                raw_line = await self.process.stdout.readline()
                if not raw_line:
                    break
                text = raw_line.decode("utf-8", errors="replace").strip()
                if not text:
                    continue
                try:
                    msg = json.loads(text)
                except json.JSONDecodeError:
                    continue
                if not isinstance(msg, dict):
                    continue

                if "id" in msg and "method" not in msg:
                    req_id = msg["id"]
                    fut = self._pending.pop(req_id, None)
                    if fut and not fut.done():
                        if "error" in msg and msg["error"] is not None:
                            err = msg["error"]
                            err_msg = (
                                err.get("message") if isinstance(err, dict) else str(err)
                            ) or "Codex RPC error"
                            fut.set_exception(RuntimeError(err_msg))
                        else:
                            fut.set_result(msg.get("result"))
                elif "method" in msg and "id" in msg:
                    await self.events.put(
                        {
                            "_kind": "server_request",
                            "id": msg["id"],
                            "method": msg["method"],
                            "params": msg.get("params") or {},
                        }
                    )
                elif "method" in msg:
                    await self.events.put(
                        {
                            "_kind": "notification",
                            "method": msg["method"],
                            "params": msg.get("params") or {},
                        }
                    )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            await self.events.put({"_kind": "error", "message": str(exc)})
        finally:
            for fut in list(self._pending.values()):
                if not fut.done():
                    fut.set_exception(RuntimeError("Codex app-server connection closed"))
            self._pending.clear()
            await self.events.put({"_kind": "eof"})

    async def _send_json(self, payload: dict[str, Any]) -> None:
        if self._closed or not self.process or not self.process.stdin:
            raise RuntimeError("Codex app-server process is not running")
        data = (json.dumps(payload, ensure_ascii=False) + "\n").encode("utf-8")
        async with self._write_lock:
            self.process.stdin.write(data)
            await self.process.stdin.drain()

    async def request(
        self,
        method: str,
        params: dict[str, Any] | None = None,
        timeout: float = 30.0,
    ) -> Any:
        req_id = self._next_id
        self._next_id += 1
        loop = asyncio.get_running_loop()
        fut: asyncio.Future[Any] = loop.create_future()
        self._pending[req_id] = fut
        payload: dict[str, Any] = {"jsonrpc": "2.0", "id": req_id, "method": method}
        if params is not None:
            payload["params"] = params
        try:
            await self._send_json(payload)
            return await asyncio.wait_for(fut, timeout=timeout)
        finally:
            self._pending.pop(req_id, None)

    async def notify(self, method: str, params: dict[str, Any] | None = None) -> None:
        payload: dict[str, Any] = {"jsonrpc": "2.0", "method": method}
        if params is not None:
            payload["params"] = params
        await self._send_json(payload)

    async def respond(self, req_id: Any, result: dict[str, Any]) -> None:
        await self._send_json({"jsonrpc": "2.0", "id": req_id, "result": result})

    async def respond_error(self, req_id: Any, code: int, message: str) -> None:
        await self._send_json(
            {
                "jsonrpc": "2.0",
                "id": req_id,
                "error": {"code": code, "message": message},
            }
        )

    async def initialize(self) -> dict[str, Any]:
        result = await self.request(
            "initialize",
            {
                "clientInfo": {"name": "ai-chat-agent", "version": "0.2.0"},
                "capabilities": {"experimentalApi": True},
            },
            timeout=20.0,
        )
        await self.notify("initialized", {})
        return result if isinstance(result, dict) else {}

    async def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        if self._reader_task:
            self._reader_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await self._reader_task
            self._reader_task = None
        if self.process:
            if self.process.stdin:
                with contextlib.suppress(Exception):
                    self.process.stdin.close()
            if self.process.returncode is None:
                with contextlib.suppress(ProcessLookupError):
                    self.process.terminate()
                try:
                    await asyncio.wait_for(self.process.wait(), timeout=3.0)
                except asyncio.TimeoutError:
                    with contextlib.suppress(ProcessLookupError):
                        self.process.kill()
                    with contextlib.suppress(Exception):
                        await asyncio.wait_for(self.process.wait(), timeout=2.0)
            self.process = None


def create_codex_client(provider: dict[str, Any] | None = None) -> CodexAppServerClient:
    """Factory function for CodexAppServerClient (monkeypatchable in tests)."""
    binary = resolve_codex_binary()
    extra_args, env, _ = build_codex_cli_args(provider)
    return CodexAppServerClient(
        binary_path=binary,
        env_overrides=env,
        extra_args=extra_args,
    )


def _extract_models(model_list_result: Any) -> list[str]:
    items = (model_list_result or {}).get("data") if isinstance(model_list_result, dict) else []
    models: list[str] = []
    seen: set[str] = set()
    for m in items or []:
        if not isinstance(m, dict):
            continue
        if m.get("hidden"):
            continue
        mid = str(m.get("model") or m.get("id") or "").strip()
        if mid and mid not in seen:
            seen.add(mid)
            models.append(mid)
    return models


async def get_codex_status(provider: dict[str, Any] | None = None) -> dict[str, Any]:
    """Probe local Codex CLI binary, version, auth status (redacted), and models."""
    binary = resolve_codex_binary()
    if not binary:
        return {
            "available": False,
            "binary_path": "",
            "version": "",
            "authenticated": False,
            "account_type": "none",
            "plan_type": "",
            "models": [],
            "error": "Codex CLI binary not found",
        }

    try:
        async with create_codex_client(provider) as client:
            init_res = await client.initialize()
            user_agent = str(init_res.get("userAgent") or "")
            ver_match = VERSION_RE.search(user_agent)
            version = ver_match.group(1) if ver_match else ""

            acct_res = await client.request("account/read", {}, timeout=15.0)
            account = (acct_res or {}).get("account") if isinstance(acct_res, dict) else None
            if isinstance(account, dict):
                account_type = str(account.get("type") or "unknown")
                plan_type = str(account.get("planType") or "")
                authenticated = True
            else:
                account_type = "none"
                plan_type = ""
                authenticated = False

            # Never expose raw email or account ID in API responses
            model_res = await client.request("model/list", {}, timeout=15.0)
            models = _extract_models(model_res)

            return {
                "available": True,
                "binary_path": binary,
                "version": version,
                "authenticated": authenticated,
                "account_type": account_type,
                "plan_type": plan_type,
                "models": models,
                "error": None,
            }
    except Exception as exc:
        return {
            "available": False,
            "binary_path": binary,
            "version": "",
            "authenticated": False,
            "account_type": "none",
            "plan_type": "",
            "models": [],
            "error": str(exc),
        }


async def list_codex_models(provider: dict[str, Any] | None = None) -> list[str]:
    """Return available models from a custom Responses endpoint or Codex app-server."""
    base_url = ((provider or {}).get("base_url") or "").strip().rstrip("/")
    if base_url:
        import httpx
        from app.services.llm_router import resolve_api_key

        api_key = resolve_api_key((provider or {}).get("api_key"))
        headers = {"Authorization": f"Bearer {api_key}"} if api_key else {}
        async with httpx.AsyncClient(timeout=15.0) as client:
            url = f"{base_url}/models" if not base_url.endswith("/models") else base_url
            res = await client.get(url, headers=headers)
            if res.status_code == 404 and not base_url.endswith("/v1") and not base_url.endswith("/models"):
                res = await client.get(f"{base_url}/v1/models", headers=headers)
            res.raise_for_status()
            data = res.json()
            return sorted({str(m["id"]) for m in data.get("data", []) if isinstance(m, dict) and m.get("id")})

    async with create_codex_client(provider) as client:
        await client.initialize()
        model_res = await client.request("model/list", {}, timeout=15.0)
        return _extract_models(model_res)


async def test_codex_connection(provider: dict[str, Any], model: str) -> dict[str, Any]:
    """Test Codex SDK availability and authentication (native login or custom provider)."""
    start = time.perf_counter()
    base_url = (provider.get("base_url") or "").strip()
    if base_url:
        binary = resolve_codex_binary()
        if not binary:
            return {
                "ok": False,
                "latency_ms": max(1, int((time.perf_counter() - start) * 1000)),
                "model": model,
                "error": "Codex CLI binary not found",
            }
        raw_key = (provider.get("api_key") or "").strip()
        if not raw_key:
            return {
                "ok": False,
                "latency_ms": max(1, int((time.perf_counter() - start) * 1000)),
                "model": model,
                "error": "API Key is required for custom Codex SDK base_url",
            }
        try:
            async with create_codex_client(provider) as client:
                await client.initialize()
                cfg_res = await client.request("config/read", {}, timeout=15.0)
                cfg = (cfg_res or {}).get("config") if isinstance(cfg_res, dict) else {}
                if isinstance(cfg, dict) and cfg.get("model_provider") != "custom":
                    return {
                        "ok": False,
                        "latency_ms": max(1, int((time.perf_counter() - start) * 1000)),
                        "model": model,
                        "error": "Failed to load custom model_provider into codex app-server",
                    }
            return {
                "ok": True,
                "latency_ms": max(1, int((time.perf_counter() - start) * 1000)),
                "model": model,
                "error": None,
            }
        except Exception as exc:
            return {
                "ok": False,
                "latency_ms": max(1, int((time.perf_counter() - start) * 1000)),
                "model": model,
                "error": str(exc),
            }

    status = await get_codex_status(provider)
    latency_ms = max(1, int((time.perf_counter() - start) * 1000))

    if not status["available"]:
        return {
            "ok": False,
            "latency_ms": latency_ms,
            "model": model,
            "error": status.get("error") or "Codex SDK is unavailable",
        }

    has_override_key = bool((provider.get("api_key") or "").strip())
    if not status["authenticated"] and not has_override_key:
        return {
            "ok": False,
            "latency_ms": latency_ms,
            "model": model,
            "error": "Codex is not logged in (run `codex login` or configure an API Key)",
        }

    return {
        "ok": True,
        "latency_ms": latency_ms,
        "model": model,
        "error": None,
    }


async def compact_codex_thread(thread_id: str, provider: dict[str, Any] | None = None) -> bool:
    """Trigger native Codex thread compaction (`thread/compact/start`)."""
    if not thread_id:
        return False
    custom_provider_id = "custom" if (provider and (provider.get("base_url") or "").strip()) else None
    resume_params: dict[str, Any] = {"threadId": thread_id}
    if custom_provider_id:
        resume_params["modelProvider"] = custom_provider_id
    async with create_codex_client(provider) as client:
        await client.initialize()
        await client.request("thread/resume", resume_params, timeout=20.0)
        await client.request("thread/compact/start", {"threadId": thread_id}, timeout=20.0)
        deadline = time.monotonic() + 10.0
        while time.monotonic() < deadline:
            remaining = max(0.1, deadline - time.monotonic())
            try:
                evt = await asyncio.wait_for(client.events.get(), timeout=remaining)
            except asyncio.TimeoutError:
                break
            if evt.get("_kind") == "eof":
                break
            if evt.get("_kind") == "notification" and evt.get("method") == "thread/compacted":
                return True
    return True


async def fork_codex_thread(
    thread_id: str,
    cwd: str | None = None,
    provider: dict[str, Any] | None = None,
) -> str | None:
    """Fork an existing Codex thread and return the new thread ID."""
    if not thread_id:
        return None
    custom_provider_id = "custom" if (provider and (provider.get("base_url") or "").strip()) else None
    params: dict[str, Any] = {"threadId": thread_id}
    if custom_provider_id:
        params["modelProvider"] = custom_provider_id
    if cwd and Path(cwd).exists():
        params["cwd"] = cwd
    async with create_codex_client(provider) as client:
        await client.initialize()
        res = await client.request("thread/fork", params, timeout=20.0)
        thread = (res or {}).get("thread") if isinstance(res, dict) else None
        if isinstance(thread, dict) and thread.get("id"):
            return str(thread["id"])
    return None


def _build_turn_input(
    text: str,
    attachments: list[dict[str, Any]] | None = None,
) -> list[dict[str, Any]]:
    text_parts: list[str] = []
    if (text or "").strip():
        text_parts.append(text.strip())

    image_items: list[dict[str, Any]] = []
    for att in attachments or []:
        if att.get("is_image"):
            storage_path = str(att.get("storage_path") or "").strip()
            if storage_path and Path(storage_path).exists():
                image_items.append({"type": "localImage", "path": storage_path})
        else:
            extracted = str(att.get("extracted_text") or "").strip()
            if extracted:
                fname = att.get("filename") or "attachment"
                text_parts.append(f"[附件: {fname}]\n{extracted}")

    items: list[dict[str, Any]] = []
    combined_text = "\n\n".join(text_parts).strip()
    if combined_text:
        items.append({"type": "text", "text": combined_text})
    items.extend(image_items)
    if not items:
        items.append({"type": "text", "text": ""})
    return items


def _normalize_codex_tool_item(item: dict[str, Any]) -> tuple[str, dict[str, Any]]:
    itype = str(item.get("type") or "tool")
    if itype == "commandExecution":
        return (
            "codex_command",
            {
                "command": item.get("command"),
                "cwd": item.get("cwd"),
            },
        )
    if itype == "fileChange":
        changes = item.get("changes") or []
        paths = [c.get("path") for c in changes if isinstance(c, dict) and c.get("path")]
        return ("codex_file_change", {"files": paths, "changes": changes})
    if itype == "mcpToolCall":
        server = item.get("server") or "mcp"
        tool = item.get("tool") or "call"
        return (f"mcp:{server}.{tool}", item.get("arguments") or {})
    if itype == "dynamicToolCall":
        return (str(item.get("tool") or "dynamic_tool"), item.get("arguments") or {})
    if itype == "webSearch":
        return ("codex_web_search", {"query": item.get("query")})
    if itype == "imageView":
        return ("codex_image_view", {"path": item.get("path")})
    if itype == "collabAgentToolCall":
        return ("codex_subagent", {"tool": item.get("tool"), "prompt": item.get("prompt")})
    if itype == "imageGeneration":
        return ("codex_image_gen", {"prompt": item.get("revisedPrompt") or ""})
    return (f"codex_{itype}", {k: v for k, v in item.items() if k not in ("id", "type")})


def _format_codex_tool_output(item: dict[str, Any], buffered_output: str = "") -> str:
    itype = str(item.get("type") or "")
    if itype == "commandExecution":
        parts: list[str] = []
        if item.get("exitCode") is not None:
            parts.append(f"exit_code={item.get('exitCode')}")
        out = item.get("aggregatedOutput") or buffered_output or ""
        if out:
            parts.append(str(out))
        return "\n".join(parts) if parts else f"status={item.get('status') or 'completed'}"

    if itype == "fileChange":
        changes = item.get("changes") or []
        if changes:
            lines = []
            for c in changes:
                if not isinstance(c, dict):
                    continue
                kind = c.get("kind")
                kind_str = kind.get("type") if isinstance(kind, dict) else str(kind or "update")
                lines.append(f"[{kind_str}] {c.get('path') or ''}")
                if c.get("diff"):
                    lines.append(str(c["diff"]))
            if lines:
                return "\n".join(lines)
        return buffered_output or f"status={item.get('status') or 'completed'}"

    if itype in ("mcpToolCall", "dynamicToolCall"):
        if item.get("error"):
            return json.dumps({"error": item.get("error")}, ensure_ascii=False)
        res = item.get("result") if itype == "mcpToolCall" else item.get("contentItems")
        if isinstance(res, str):
            return res
        return json.dumps(res if res is not None else {"status": item.get("status")}, ensure_ascii=False)

    if itype == "webSearch":
        return json.dumps(
            {"query": item.get("query"), "results": item.get("results")},
            ensure_ascii=False,
        )

    if itype == "imageGeneration":
        if item.get("failure"):
            return json.dumps({"error": item.get("failure")}, ensure_ascii=False)
        return json.dumps(
            {"savedPath": item.get("savedPath"), "revisedPrompt": item.get("revisedPrompt")},
            ensure_ascii=False,
        )

    return json.dumps(
        {k: v for k, v in item.items() if k not in ("id", "type")},
        ensure_ascii=False,
    )


def _normalize_approval_request(
    method: str,
    req_id: Any,
    params: dict[str, Any],
) -> tuple[str, str, dict[str, Any]]:
    if method == "item/commandExecution/requestApproval":
        call_id = str(params.get("itemId") or params.get("approvalId") or f"codex_cmd_{req_id}")
        args = {
            "command": params.get("command"),
            "cwd": params.get("cwd"),
            "reason": params.get("reason"),
        }
        return call_id, "codex_command", args
    if method == "item/fileChange/requestApproval":
        call_id = str(params.get("itemId") or f"codex_patch_{req_id}")
        args = {
            "grantRoot": params.get("grantRoot"),
            "reason": params.get("reason"),
        }
        return call_id, "codex_file_change", args
    if method == "item/permissions/requestApproval":
        call_id = str(params.get("itemId") or f"codex_perm_{req_id}")
        args = {
            "permissions": params.get("permissions"),
            "reason": params.get("reason"),
        }
        return call_id, "codex_permissions", args
    if method == "applyPatchApproval":
        call_id = str(params.get("callId") or params.get("itemId") or f"codex_patch_{req_id}")
        return call_id, "codex_file_change", params
    call_id = str(params.get("callId") or params.get("itemId") or f"codex_exec_{req_id}")
    return call_id, "codex_command", params


def _build_approval_response(
    method: str,
    params: dict[str, Any],
    approved: bool,
) -> dict[str, Any]:
    if method in ("item/commandExecution/requestApproval", "item/fileChange/requestApproval"):
        return {"decision": "accept" if approved else "decline"}
    if method == "item/permissions/requestApproval":
        return {
            "permissions": (params.get("permissions") or {}) if approved else {},
            "scope": "turn",
        }
    return {"decision": "approved" if approved else "denied"}


def _extract_reasoning_text(item: dict[str, Any]) -> str:
    summary = item.get("summary")
    if isinstance(summary, list):
        text = "\n".join(str(s) for s in summary if s)
        if text:
            return text
    elif isinstance(summary, str) and summary.strip():
        return summary.strip()
    content = item.get("content")
    if isinstance(content, list):
        return "\n".join(str(c) for c in content if c)
    return str(content or "")


async def _persist_codex_thread_id(session_id: str, thread_id: str) -> None:
    async with get_db() as db:
        await db.execute(
            "UPDATE sessions SET codex_thread_id = ?, updated_at = ? WHERE id = ?",
            (thread_id, utc_now_iso(), session_id),
        )
        await db.commit()


async def stream_codex_turn(
    turn: dict[str, Any],
    pending_confirmations: dict[str, asyncio.Future[bool]],
    sse_frame_fn: Callable[[dict[str, Any]], str],
    persist_assistant_fn: Callable[..., Awaitable[str | None]],
    hitl_timeout: float = 300.0,
) -> AsyncIterator[str]:
    """Execute one chat turn through official Codex app-server and yield SSE frames."""
    content_parts: list[str] = []
    reasoning_parts: list[str] = []
    tool_call_records: list[dict[str, Any]] = []
    item_output_buffers: dict[str, str] = {}
    started_tools: dict[str, tuple[str, dict[str, Any]]] = {}
    total_usage: dict[str, Any] = {
        "prompt_tokens": 0,
        "completion_tokens": 0,
        "total_tokens": 0,
    }
    start_ts = time.perf_counter()
    saved = False

    session_id = turn["session_id"]
    provider = turn["provider"]
    model = turn["model"]
    approval_policy, sandbox = map_approval_and_sandbox(turn.get("approval_mode"))

    ws = (turn.get("workspace_path") or "").strip()
    if ws and Path(ws).exists() and Path(ws).is_dir():
        cwd = str(Path(ws).resolve())
    else:
        cwd = str(DEFAULT_WORKSPACE_ROOT)

    user_input = _build_turn_input(
        str(turn.get("raw_user_content") or ""),
        turn.get("raw_attachments") or [],
    )
    dev_instructions = (turn.get("codex_developer_instructions") or "").strip() or None
    existing_thread_id = turn.get("codex_thread_id")
    is_temp = bool(turn.get("is_temporary"))
    reset_thread = bool(turn.get("reset_codex_thread"))

    thread_id: str | None = None
    turn_id: str | None = None
    client: CodexAppServerClient | None = None

    async def save_if_needed() -> str | None:
        nonlocal saved
        if saved or is_temp:
            saved = True
            return None
        full_content = "".join(content_parts)
        full_reasoning = "".join(reasoning_parts)
        if not full_content and not full_reasoning and not tool_call_records:
            saved = True
            return None
        saved = True
        total_usage["duration_ms"] = max(1, int((time.perf_counter() - start_ts) * 1000))
        return await persist_assistant_fn(
            session_id=session_id,
            parent_id=turn.get("parent_for_assistant"),
            content=full_content,
            reasoning_content=full_reasoning,
            provider_id=turn["provider_id"],
            model=model,
            tool_calls=tool_call_records,
            usage=total_usage,
        )

    try:
        client = create_codex_client(provider)
        await client.start()
        await client.initialize()

        custom_provider_id = "custom" if (provider.get("base_url") or "").strip() else None
        resumed = False
        if existing_thread_id and not is_temp and not reset_thread:
            try:
                resume_params: dict[str, Any] = {
                    "threadId": existing_thread_id,
                    "cwd": cwd,
                    "model": model,
                    "approvalPolicy": approval_policy,
                    "sandbox": sandbox,
                }
                if custom_provider_id:
                    resume_params["modelProvider"] = custom_provider_id
                res = await client.request("thread/resume", resume_params, timeout=30.0)
                thread = (res or {}).get("thread") if isinstance(res, dict) else None
                if isinstance(thread, dict) and thread.get("id"):
                    thread_id = str(thread["id"])
                    resumed = True
            except Exception:
                resumed = False

        if not resumed:
            start_params: dict[str, Any] = {
                "model": model,
                "cwd": cwd,
                "approvalPolicy": approval_policy,
                "sandbox": sandbox,
                "ephemeral": is_temp,
            }
            if custom_provider_id:
                start_params["modelProvider"] = custom_provider_id
            if dev_instructions:
                start_params["developerInstructions"] = dev_instructions
            res = await client.request("thread/start", start_params, timeout=30.0)
            thread = (res or {}).get("thread") if isinstance(res, dict) else None
            if not isinstance(thread, dict) or not thread.get("id"):
                raise RuntimeError("Codex thread/start returned no thread id")
            thread_id = str(thread["id"])

        if not is_temp and thread_id != existing_thread_id:
            await _persist_codex_thread_id(session_id, thread_id)

        turn_params: dict[str, Any] = {
            "threadId": thread_id,
            "input": user_input,
            "model": model,
            "cwd": cwd,
            "approvalPolicy": approval_policy,
        }
        effort = turn.get("reasoning_effort")
        if effort:
            turn_params["effort"] = effort
        turn_res = await client.request("turn/start", turn_params, timeout=30.0)
        turn_obj = (turn_res or {}).get("turn") if isinstance(turn_res, dict) else None
        if isinstance(turn_obj, dict) and turn_obj.get("id"):
            turn_id = str(turn_obj["id"])

        while True:
            evt = await client.events.get()
            kind = evt.get("_kind")

            if kind == "eof":
                break

            if kind == "error":
                yield sse_frame_fn({"type": "error", "message": evt.get("message") or "Codex error"})
                break

            if kind == "server_request":
                req_id = evt["id"]
                method = evt["method"]
                params = evt.get("params") or {}

                if method in APPROVAL_REQUEST_METHODS:
                    call_id, tool_name, tool_args = _normalize_approval_request(method, req_id, params)
                    if call_id not in started_tools:
                        started_tools[call_id] = (tool_name, tool_args)
                        yield sse_frame_fn(
                            {
                                "type": "tool_call",
                                "call_id": call_id,
                                "name": tool_name,
                                "arguments": tool_args,
                                "requires_confirmation": True,
                            }
                        )
                    loop = asyncio.get_running_loop()
                    fut: asyncio.Future[bool] = loop.create_future()
                    pending_confirmations[call_id] = fut
                    yield sse_frame_fn(
                        {
                            "type": "tool_confirm_required",
                            "call_id": call_id,
                            "name": tool_name,
                            "arguments": tool_args,
                        }
                    )
                    try:
                        approved = await asyncio.wait_for(fut, timeout=hitl_timeout)
                    except asyncio.TimeoutError:
                        approved = False
                    finally:
                        pending_confirmations.pop(call_id, None)

                    await client.respond(req_id, _build_approval_response(method, params, approved))
                else:
                    await client.respond_error(
                        req_id, -32601, f"Unsupported server request: {method}"
                    )
                continue

            if kind != "notification":
                continue

            method = evt["method"]
            params = evt.get("params") or {}

            if method in ("item/reasoning/summaryTextDelta", "item/reasoning/textDelta"):
                delta = str(params.get("delta") or "")
                if delta:
                    reasoning_parts.append(delta)
                    yield sse_frame_fn({"type": "reasoning", "content": delta})

            elif method == "item/agentMessage/delta":
                delta = str(params.get("delta") or "")
                if delta:
                    content_parts.append(delta)
                    yield sse_frame_fn({"type": "delta", "content": delta})

            elif method in (
                "item/commandExecution/outputDelta",
                "item/fileChange/outputDelta",
            ):
                item_id = str(params.get("itemId") or "")
                delta = str(params.get("delta") or "")
                if item_id and delta:
                    item_output_buffers[item_id] = item_output_buffers.get(item_id, "") + delta

            elif method == "item/started":
                item = params.get("item") or {}
                if not isinstance(item, dict):
                    continue
                itype = str(item.get("type") or "")
                item_id = str(item.get("id") or "")
                if itype in TOOL_ITEM_TYPES and item_id and item_id not in started_tools:
                    tool_name, tool_args = _normalize_codex_tool_item(item)
                    started_tools[item_id] = (tool_name, tool_args)
                    yield sse_frame_fn(
                        {
                            "type": "tool_call",
                            "call_id": item_id,
                            "name": tool_name,
                            "arguments": tool_args,
                            "requires_confirmation": False,
                        }
                    )

            elif method == "item/completed":
                item = params.get("item") or {}
                if not isinstance(item, dict):
                    continue
                itype = str(item.get("type") or "")
                item_id = str(item.get("id") or "")

                if itype in TOOL_ITEM_TYPES:
                    if item_id in started_tools:
                        tool_name, tool_args = started_tools[item_id]
                    else:
                        tool_name, tool_args = _normalize_codex_tool_item(item)
                        started_tools[item_id] = (tool_name, tool_args)
                        yield sse_frame_fn(
                            {
                                "type": "tool_call",
                                "call_id": item_id,
                                "name": tool_name,
                                "arguments": tool_args,
                                "requires_confirmation": False,
                            }
                        )
                    output_str = _format_codex_tool_output(
                        item, item_output_buffers.pop(item_id, "")
                    )
                    tool_call_records.append(
                        {
                            "call_id": item_id,
                            "name": tool_name,
                            "arguments": tool_args,
                            "output": output_str,
                        }
                    )
                    yield sse_frame_fn(
                        {
                            "type": "tool_result",
                            "call_id": item_id,
                            "name": tool_name,
                            "output": output_str,
                        }
                    )

                elif itype == "agentMessage" and not content_parts:
                    text = str(item.get("text") or "")
                    if text:
                        content_parts.append(text)
                        yield sse_frame_fn({"type": "delta", "content": text})

                elif itype == "reasoning" and not reasoning_parts:
                    rtext = _extract_reasoning_text(item)
                    if rtext:
                        reasoning_parts.append(rtext)
                        yield sse_frame_fn({"type": "reasoning", "content": rtext})

            elif method == "thread/tokenUsage/updated":
                tu = params.get("tokenUsage") or {}
                breakdown = (tu.get("last") or tu.get("total")) if isinstance(tu, dict) else None
                if isinstance(breakdown, dict):
                    total_usage["prompt_tokens"] = int(breakdown.get("inputTokens") or 0)
                    total_usage["completion_tokens"] = int(breakdown.get("outputTokens") or 0)
                    total_usage["total_tokens"] = int(breakdown.get("totalTokens") or 0)
                    total_usage["cached_input_tokens"] = int(
                        breakdown.get("cachedInputTokens") or 0
                    )
                    total_usage["reasoning_output_tokens"] = int(
                        breakdown.get("reasoningOutputTokens") or 0
                    )

            elif method in ("hook/started", "hook/completed"):
                yield sse_frame_fn(
                    {
                        "type": "hook_event",
                        "event": method,
                        "results": [params],
                    }
                )

            elif method == "error":
                if not params.get("willRetry"):
                    err_obj = params.get("error") or {}
                    err_msg = (
                        err_obj.get("message") if isinstance(err_obj, dict) else str(err_obj)
                    ) or str(params.get("message") or "Codex error")
                    yield sse_frame_fn({"type": "error", "message": err_msg})

            elif method == "turn/completed":
                completed_turn = params.get("turn") or {}
                if isinstance(completed_turn, dict) and completed_turn.get("status") == "failed":
                    err_obj = completed_turn.get("error") or {}
                    err_msg = (
                        err_obj.get("message") if isinstance(err_obj, dict) else str(err_obj)
                    ) or "Codex turn failed"
                    yield sse_frame_fn({"type": "error", "message": err_msg})
                break

        saved_id = await save_if_needed()
        yield sse_frame_fn(
            {
                "type": "done",
                "message_id": saved_id,
                "user_message_id": turn.get("user_message_id"),
                "session_title": turn.get("session_title"),
                "usage": total_usage,
                "codex_thread_id": thread_id,
            }
        )

    except asyncio.CancelledError:
        if client and thread_id and turn_id:
            with contextlib.suppress(Exception):
                await client.request(
                    "turn/interrupt",
                    {"threadId": thread_id, "turnId": turn_id},
                    timeout=2.0,
                )
        await save_if_needed()
        raise
    except Exception as exc:
        await save_if_needed()
        yield sse_frame_fn({"type": "error", "message": str(exc)})
    finally:
        if client:
            await client.close()
