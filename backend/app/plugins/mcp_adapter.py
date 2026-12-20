"""Persistent MCP (Model Context Protocol) Client Manager supporting stdio and HTTP/SSE servers."""

from __future__ import annotations

import asyncio
import json
import os
import re
import subprocess
import threading
from collections import deque
from typing import Any

import httpx

from app.plugins import ToolAdapter


def _safe_name(raw: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_]", "_", raw).strip("_")[:60] or "mcp_tool"


class PersistentMCPStdioClient:
    """Long-lived MCP stdio client maintaining an active subprocess and JSON-RPC session."""

    def __init__(self, plugin_id: str, config: dict[str, Any]) -> None:
        self.plugin_id = plugin_id
        self.config = config
        self.proc: subprocess.Popen[bytes] | None = None
        self.status: str = "stopped"
        self.last_error: str | None = None
        self.logs: deque[str] = deque(maxlen=100)
        self._lock = asyncio.Lock()
        self._req_id = 0
        self._stderr_thread: threading.Thread | None = None

    async def ensure_connected(self) -> None:
        if self.proc and self.proc.poll() is None and self.status == "connected":
            return
        await self.start()

    async def start(self) -> None:
        await self.stop()
        cmd = self.config.get("command")
        if not cmd:
            self.status = "error"
            self.last_error = "Missing command"
            raise ValueError("MCP stdio plugin missing 'command'")

        args = list(self.config.get("args") or [])
        env = os.environ.copy()
        env.update(dict(self.config.get("env") or {}))

        self.status = "starting"
        self.last_error = None
        try:
            self.proc = subprocess.Popen(
                [cmd, *args],
                stdin=subprocess.PIPE,
                stdout=subprocess.PIPE,
                stderr=subprocess.PIPE,
                env=env,
            )
            self._stderr_thread = threading.Thread(target=self._drain_stderr_sync, daemon=True)
            self._stderr_thread.start()
            await self._send_rpc_unlocked(
                "initialize",
                {
                    "protocolVersion": "2024-11-05",
                    "capabilities": {},
                    "clientInfo": {"name": "ai-chat-agent", "version": "0.3.0"},
                },
            )
            # Send initialized notification
            if self.proc.stdin:
                notif = (json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}) + "\n").encode("utf-8")

                def _write_notif() -> None:
                    assert self.proc and self.proc.stdin
                    self.proc.stdin.write(notif)
                    self.proc.stdin.flush()

                await asyncio.to_thread(_write_notif)
            self.status = "connected"
        except Exception as exc:
            self.status = "error"
            self.last_error = str(exc)
            await self.stop()
            raise

    def _drain_stderr_sync(self) -> None:
        proc = self.proc
        if not proc or not proc.stderr:
            return
        try:
            for line in iter(proc.stderr.readline, b""):
                if not line:
                    break
                self.logs.append(line.decode("utf-8", errors="replace").rstrip())
        except Exception:
            pass

    async def stop(self) -> None:
        proc = self.proc
        self.proc = None
        if proc and proc.poll() is None:
            try:
                proc.kill()
                await asyncio.to_thread(proc.wait, 3)
            except Exception:
                pass
        if self.status != "error":
            self.status = "stopped"

    async def _send_rpc_unlocked(
        self, method: str, params: dict[str, Any] | None = None, timeout: float = 20.0
    ) -> dict[str, Any]:
        if not self.proc or not self.proc.stdin or not self.proc.stdout:
            raise RuntimeError("MCP stdio subprocess is not running")
        self._req_id += 1
        target_id = self._req_id
        payload = {
            "jsonrpc": "2.0",
            "id": target_id,
            "method": method,
            "params": params or {},
        }
        raw_line = (json.dumps(payload) + "\n").encode("utf-8")

        def _write_and_read() -> dict[str, Any]:
            assert self.proc and self.proc.stdin and self.proc.stdout
            self.proc.stdin.write(raw_line)
            self.proc.stdin.flush()
            while True:
                line_b = self.proc.stdout.readline()
                if not line_b:
                    raise RuntimeError("MCP stdio server closed stdout unexpectedly")
                line = line_b.decode("utf-8", errors="replace").strip()
                if not line:
                    continue
                try:
                    msg = json.loads(line)
                except json.JSONDecodeError:
                    self.logs.append(line)
                    continue
                if msg.get("id") == target_id:
                    return msg

        return await asyncio.wait_for(asyncio.to_thread(_write_and_read), timeout=timeout)

    async def request(self, method: str, params: dict[str, Any] | None = None) -> dict[str, Any]:
        async with self._lock:
            await self.ensure_connected()
            try:
                return await self._send_rpc_unlocked(method, params)
            except Exception as exc:
                self.status = "error"
                self.last_error = str(exc)
                await self.stop()
                raise


class MCPClientPool:
    """Global registry of long-lived MCP stdio clients keyed by plugin_id."""

    def __init__(self) -> None:
        self._clients: dict[str, PersistentMCPStdioClient] = {}

    def get_or_create(self, plugin_id: str, config: dict[str, Any]) -> PersistentMCPStdioClient:
        existing = self._clients.get(plugin_id)
        if existing and existing.config == config:
            return existing
        client = PersistentMCPStdioClient(plugin_id, config)
        self._clients[plugin_id] = client
        return client

    async def restart(self, plugin_id: str, config: dict[str, Any]) -> dict[str, Any]:
        old = self._clients.pop(plugin_id, None)
        if old:
            await old.stop()
        client = PersistentMCPStdioClient(plugin_id, config)
        self._clients[plugin_id] = client
        try:
            await client.start()
        except Exception:
            pass
        return self.get_status(plugin_id)

    async def stop(self, plugin_id: str) -> None:
        client = self._clients.pop(plugin_id, None)
        if client:
            await client.stop()

    def get_status(self, plugin_id: str) -> dict[str, Any]:
        client = self._clients.get(plugin_id)
        if not client:
            return {"status": "idle", "last_error": None, "logs": []}
        return {
            "status": client.status,
            "last_error": client.last_error,
            "logs": list(client.logs),
        }


MCP_CLIENT_POOL = MCPClientPool()


async def _mcp_http_rpc(
    url: str,
    headers: dict[str, str],
    method: str,
    params: dict[str, Any] | None = None,
) -> dict[str, Any]:
    async with httpx.AsyncClient(timeout=20) as client:
        res = await client.post(
            url,
            headers={"Content-Type": "application/json", **headers},
            json={"jsonrpc": "2.0", "id": 1, "method": method, "params": params or {}},
        )
        res.raise_for_status()
        return res.json()


class MCPToolAdapter(ToolAdapter):
    category = "mcp"

    def __init__(
        self,
        plugin_id: str,
        exposed_name: str,
        remote_name: str,
        description: str,
        input_schema: dict[str, Any],
        plugin_type: str,
        config: dict[str, Any],
        requires_confirmation: bool = False,
    ) -> None:
        self._plugin_id = plugin_id
        self._exposed_name = exposed_name
        self._remote_name = remote_name
        self._description = description
        self._input_schema = input_schema or {"type": "object", "properties": {}}
        self._plugin_type = plugin_type
        self._config = config
        self.requires_confirmation = requires_confirmation

    @property
    def name(self) -> str:
        return self._exposed_name

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self._exposed_name,
                "description": self._description,
                "parameters": self._input_schema,
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        try:
            if self._plugin_type == "mcp_stdio":
                client = MCP_CLIENT_POOL.get_or_create(self._plugin_id, self._config)
                resp = await client.request(
                    "tools/call", {"name": self._remote_name, "arguments": arguments}
                )
            else:
                resp = await _mcp_http_rpc(
                    url=self._config["url"],
                    headers=dict(self._config.get("headers") or {}),
                    method="tools/call",
                    params={"name": self._remote_name, "arguments": arguments},
                )
            return json.dumps(resp.get("result", resp), ensure_ascii=False)
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


async def load_mcp_tools(
    plugin_id: str,
    plugin_name: str,
    plugin_type: str,
    config: dict[str, Any],
    requires_confirmation: bool = False,
) -> list[ToolAdapter]:
    """Discover tools from a persistent MCP stdio or HTTP/SSE server."""
    try:
        if plugin_type == "mcp_stdio":
            if not config.get("command"):
                return []
            client = MCP_CLIENT_POOL.get_or_create(plugin_id, config)
            resp = await client.request("tools/list")
        else:
            if not config.get("url"):
                return []
            resp = await _mcp_http_rpc(
                url=config["url"],
                headers=dict(config.get("headers") or {}),
                method="tools/list",
            )
    except Exception:
        return []

    raw_tools = (resp.get("result") or {}).get("tools") or []
    prefix = _safe_name(plugin_name.lower())
    adapters: list[ToolAdapter] = []
    for item in raw_tools:
        r_name = item.get("name")
        if not r_name:
            continue
        adapters.append(
            MCPToolAdapter(
                plugin_id=plugin_id,
                exposed_name=_safe_name(f"mcp_{prefix}_{r_name}"),
                remote_name=r_name,
                description=item.get("description") or r_name,
                input_schema=item.get("inputSchema") or {"type": "object", "properties": {}},
                plugin_type=plugin_type,
                config=config,
                requires_confirmation=requires_confirmation,
            )
        )
    return adapters
