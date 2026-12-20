"""Plugin CRUD, MCP persistent pool status/restart, OpenAPI URL import, hot-reload, and tool testing."""

from __future__ import annotations

import json
import uuid
from typing import Any

import httpx
from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel

from app.db import get_db, utc_now_iso
from app.plugins.local_loader import discover_local_tools
from app.plugins.mcp_adapter import MCP_CLIENT_POOL, load_mcp_tools
from app.plugins.openapi_adapter import load_openapi_tools, parse_openapi_schema
from app.schemas import PluginCreate, PluginResponse, PluginUpdate

router = APIRouter(prefix="/api/plugins", tags=["plugins"])


class OpenAPIFetchRequest(BaseModel):
    url: str


class MCPServersImportRequest(BaseModel):
    mcpServers: dict[str, Any]


class TestToolRequest(BaseModel):
    tool_name: str
    arguments: dict[str, Any] = {}


@router.get("", response_model=list[PluginResponse])
async def list_plugins() -> list[PluginResponse]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM plugins ORDER BY created_at DESC")
        rows = await cursor.fetchall()
    return [PluginResponse.from_row(dict(r)) for r in rows]


@router.get("/local-tools")
async def list_local_python_tools() -> list[dict[str, Any]]:
    adapters = discover_local_tools()
    return [
        {
            "name": a.name,
            "description": a.get_schema()["function"]["description"],
            "parameters": a.get_schema()["function"]["parameters"],
        }
        for a in adapters
    ]


@router.post("/local-tools/reload")
async def reload_local_python_tools() -> list[dict[str, Any]]:
    """Hot-reload all Python tool modules under backend/app/plugins/local/."""
    adapters = discover_local_tools(force_reload=True)
    return [
        {
            "name": a.name,
            "description": a.get_schema()["function"]["description"],
            "parameters": a.get_schema()["function"]["parameters"],
        }
        for a in adapters
    ]


@router.post("/fetch-openapi")
async def fetch_openapi_from_url(payload: OpenAPIFetchRequest) -> dict[str, Any]:
    """Fetch and parse an OpenAPI JSON/YAML document from a remote URL."""
    url = payload.url.strip()
    if not (url.startswith("http://") or url.startswith("https://")):
        raise HTTPException(status_code=400, detail="URL must start with http:// or https://")
    try:
        async with httpx.AsyncClient(timeout=20, follow_redirects=True) as client:
            res = await client.get(url)
            res.raise_for_status()
            parsed = parse_openapi_schema(res.text)
            if not parsed:
                raise ValueError("Response is not valid OpenAPI JSON or YAML")
            return {"schema": parsed}
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch OpenAPI schema: {exc}") from exc


@router.post("/import-mcp-json")
async def import_mcp_servers_json(payload: MCPServersImportRequest) -> dict[str, Any]:
    """Import Claude Desktop / Cursor standard `mcpServers` JSON config in one click."""
    created_ids: list[str] = []
    now = utc_now_iso()
    async with get_db() as db:
        for server_name, cfg in payload.mcpServers.items():
            if not isinstance(cfg, dict):
                continue
            plugin_id = str(uuid.uuid4())
            p_type = "mcp_sse" if cfg.get("url") else "mcp_stdio"
            await db.execute(
                """
                INSERT INTO plugins (
                    id, name, plugin_type, description, config_json,
                    is_enabled, requires_confirmation, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, 1, 0, ?, ?)
                """,
                (
                    plugin_id,
                    server_name.strip() or "MCP Server",
                    p_type,
                    f"Imported MCP server ({p_type})",
                    json.dumps(cfg, ensure_ascii=False),
                    now,
                    now,
                ),
            )
            created_ids.append(plugin_id)
        await db.commit()
    return {"imported": len(created_ids), "ids": created_ids}


@router.post("", response_model=PluginResponse, status_code=status.HTTP_201_CREATED)
async def create_plugin(payload: PluginCreate) -> PluginResponse:
    plugin_id = str(uuid.uuid4())
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO plugins (
                id, name, plugin_type, description, config_json,
                is_enabled, requires_confirmation, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                plugin_id,
                payload.name.strip(),
                payload.plugin_type,
                payload.description.strip(),
                json.dumps(payload.config, ensure_ascii=False),
                1 if payload.is_enabled else 0,
                1 if payload.requires_confirmation else 0,
                now,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,))
        row = await cursor.fetchone()
    return PluginResponse.from_row(dict(row))


@router.put("/{plugin_id}", response_model=PluginResponse)
async def update_plugin(plugin_id: str, payload: PluginUpdate) -> PluginResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Plugin not found")
        cur = dict(existing)
        name = payload.name.strip() if payload.name is not None else cur["name"]
        desc = payload.description.strip() if payload.description is not None else cur["description"]
        cfg_json = (
            json.dumps(payload.config, ensure_ascii=False)
            if payload.config is not None
            else cur["config_json"]
        )
        is_enabled = (
            (1 if payload.is_enabled else 0)
            if payload.is_enabled is not None
            else cur["is_enabled"]
        )
        req_confirm = (
            (1 if payload.requires_confirmation else 0)
            if payload.requires_confirmation is not None
            else cur["requires_confirmation"]
        )
        now = utc_now_iso()
        await db.execute(
            """
            UPDATE plugins
            SET name = ?, description = ?, config_json = ?, is_enabled = ?,
                requires_confirmation = ?, updated_at = ?
            WHERE id = ?
            """,
            (name, desc, cfg_json, is_enabled, req_confirm, now, plugin_id),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,))
        row = await cursor.fetchone()
    return PluginResponse.from_row(dict(row))


@router.delete("/{plugin_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_plugin(plugin_id: str) -> Response:
    await MCP_CLIENT_POOL.stop(plugin_id)
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM plugins WHERE id = ?", (plugin_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Plugin not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{plugin_id}/status")
async def get_plugin_status(plugin_id: str) -> dict[str, Any]:
    """Return runtime status and stderr logs for persistent MCP servers."""
    return MCP_CLIENT_POOL.get_status(plugin_id)


@router.post("/{plugin_id}/restart")
async def restart_plugin_server(plugin_id: str) -> dict[str, Any]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Plugin not found")
    p = dict(row)
    cfg = json.loads(p.get("config_json") or "{}")
    if p["plugin_type"] == "mcp_stdio":
        return await MCP_CLIENT_POOL.restart(plugin_id, cfg)
    return {"status": "ok", "last_error": None, "logs": []}


@router.post("/{plugin_id}/inspect")
async def inspect_plugin_tools(plugin_id: str) -> dict[str, Any]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Plugin not found")
    p = dict(row)
    cfg = json.loads(p.get("config_json") or "{}")
    if p["plugin_type"] == "openapi":
        adapters = load_openapi_tools(p["name"], cfg)
    elif p["plugin_type"] in ("mcp_stdio", "mcp_sse"):
        adapters = await load_mcp_tools(plugin_id, p["name"], p["plugin_type"], cfg)
    else:
        adapters = discover_local_tools(force_reload=True)

    return {
        "plugin_id": plugin_id,
        "status": MCP_CLIENT_POOL.get_status(plugin_id) if p["plugin_type"] == "mcp_stdio" else None,
        "tools": [
            {
                "name": a.name,
                "description": a.get_schema()["function"]["description"],
                "parameters": a.get_schema()["function"]["parameters"],
            }
            for a in adapters
        ],
    }


@router.post("/{plugin_id}/test-tool")
async def test_plugin_tool(plugin_id: str, payload: TestToolRequest) -> dict[str, Any]:
    """Execute a single tool from this plugin directly for interactive debugging."""
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM plugins WHERE id = ?", (plugin_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Plugin not found")
    p = dict(row)
    cfg = json.loads(p.get("config_json") or "{}")
    if p["plugin_type"] == "openapi":
        adapters = load_openapi_tools(p["name"], cfg)
    elif p["plugin_type"] in ("mcp_stdio", "mcp_sse"):
        adapters = await load_mcp_tools(plugin_id, p["name"], p["plugin_type"], cfg)
    else:
        adapters = discover_local_tools()

    target = next((a for a in adapters if a.name == payload.tool_name), None)
    if not target:
        raise HTTPException(status_code=404, detail=f"Tool '{payload.tool_name}' not found")
    output = await target.execute(payload.arguments)
    return {"tool_name": payload.tool_name, "output": output}
