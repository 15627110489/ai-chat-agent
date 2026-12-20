"""Global settings, token usage telemetry, and workspace backup export/import routes."""

from __future__ import annotations

import json
import os
from pathlib import Path
from typing import Any

from fastapi import APIRouter
from pydantic import BaseModel

from app.db import get_db, get_db_path, get_uploads_dir, utc_now_iso
from app.plugins.code_interpreter import CodeInterpreterTool
from app.plugins.workspace_tools import DEFAULT_WORKSPACE_ROOT

router = APIRouter(prefix="/api", tags=["settings"])


class StorageCleanupRequest(BaseModel):
    archived_only: bool = True


class AgentsMdUpdate(BaseModel):
    content: str


class RunPythonRequest(BaseModel):
    code: str
    session_id: str | None = None


def _dir_size_bytes(path: Path) -> int:
    if not path.exists():
        return 0
    total = 0
    for p in path.rglob("*"):
        if p.is_file():
            try:
                total += p.stat().st_size
            except OSError:
                pass
    return total


def _get_agents_md_path() -> Path:
    env_root = os.getenv("AI_CHAT_WORKSPACE_ROOT", "").strip()
    root = Path(env_root).resolve() if env_root else DEFAULT_WORKSPACE_ROOT.resolve()
    return root / "AGENTS.md"


@router.get("/settings")
async def get_settings() -> dict[str, Any]:
    async with get_db() as db:
        cursor = await db.execute("SELECT key, value_json FROM settings")
        rows = await cursor.fetchall()
    result: dict[str, Any] = {
        "theme": "dark",
        "memory_enabled": True,
        "web_search": {"tavily_api_key": ""},
    }
    for row in rows:
        try:
            result[row["key"]] = json.loads(row["value_json"])
        except Exception:
            pass
    return result


@router.put("/settings")
async def update_settings(payload: dict[str, Any]) -> dict[str, Any]:
    now = utc_now_iso()
    async with get_db() as db:
        for key, value in payload.items():
            await db.execute(
                """
                INSERT INTO settings (key, value_json, updated_at)
                VALUES (?, ?, ?)
                ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
                """,
                (key, json.dumps(value, ensure_ascii=False), now),
            )
        await db.commit()
    return await get_settings()


@router.get("/stats/usage")
async def get_usage_stats() -> dict[str, Any]:
    """Aggregate token usage, message count, and per-model breakdown."""
    async with get_db() as db:
        cursor = await db.execute("SELECT COUNT(*) AS cnt FROM sessions")
        session_count = (await cursor.fetchone())["cnt"]

        cursor = await db.execute(
            "SELECT model, usage_json FROM messages WHERE role = 'assistant'"
        )
        rows = await cursor.fetchall()

    total_messages = len(rows)
    total_prompt = 0
    total_completion = 0
    total_tokens = 0
    by_model: dict[str, dict[str, int]] = {}

    for r in rows:
        model_name = r["model"] or "unknown"
        try:
            u = json.loads(r["usage_json"] or "{}")
        except Exception:
            u = {}
        pt = int(u.get("prompt_tokens", 0) or 0)
        ct = int(u.get("completion_tokens", 0) or 0)
        tt = int(u.get("total_tokens", 0) or (pt + ct))
        total_prompt += pt
        total_completion += ct
        total_tokens += tt

        bucket = by_model.setdefault(
            model_name, {"messages": 0, "prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
        )
        bucket["messages"] += 1
        bucket["prompt_tokens"] += pt
        bucket["completion_tokens"] += ct
        bucket["total_tokens"] += tt

    return {
        "session_count": session_count,
        "assistant_messages": total_messages,
        "prompt_tokens": total_prompt,
        "completion_tokens": total_completion,
        "total_tokens": total_tokens,
        "by_model": by_model,
    }


@router.get("/export/workspace")
async def export_workspace() -> dict[str, Any]:
    """Export presets, projects, memories, plugins, sessions, and messages (excludes plaintext API keys)."""
    async with get_db() as db:
        presets = [dict(r) for r in await (await db.execute("SELECT * FROM presets")).fetchall()]
        projects = [dict(r) for r in await (await db.execute("SELECT * FROM projects")).fetchall()]
        memories = [dict(r) for r in await (await db.execute("SELECT * FROM memories")).fetchall()]
        plugins = [dict(r) for r in await (await db.execute("SELECT * FROM plugins")).fetchall()]
        sessions = [dict(r) for r in await (await db.execute("SELECT * FROM sessions")).fetchall()]
        messages = [dict(r) for r in await (await db.execute("SELECT * FROM messages")).fetchall()]
    return {
        "version": "2.1",
        "exported_at": utc_now_iso(),
        "presets": presets,
        "projects": projects,
        "memories": memories,
        "plugins": plugins,
        "sessions": sessions,
        "messages": messages,
    }


@router.get("/storage/summary")
async def get_storage_summary() -> dict[str, Any]:
    """Return local disk usage breakdown for database, uploads, and sandboxes."""
    db_path = get_db_path()
    uploads_dir = get_uploads_dir()
    sandboxes_dir = db_path.parent / "sandboxes"
    db_bytes = db_path.stat().st_size if db_path.exists() else 0
    uploads_bytes = _dir_size_bytes(uploads_dir)
    sandboxes_bytes = _dir_size_bytes(sandboxes_dir)

    async with get_db() as db:
        total_sessions = (await (await db.execute("SELECT COUNT(*) AS cnt FROM sessions")).fetchone())["cnt"]
        archived_count = (
            await (await db.execute("SELECT COUNT(*) AS cnt FROM sessions WHERE is_archived = 1")).fetchone()
        )["cnt"]

    return {
        "db_bytes": db_bytes,
        "uploads_bytes": uploads_bytes,
        "sandboxes_bytes": sandboxes_bytes,
        "total_bytes": db_bytes + uploads_bytes + sandboxes_bytes,
        "total_sessions": total_sessions,
        "archived_count": archived_count,
    }


@router.post("/storage/cleanup")
async def cleanup_storage(payload: StorageCleanupRequest) -> dict[str, int]:
    """Clean up archived chats (or all chats when archived_only is false)."""
    async with get_db() as db:
        if payload.archived_only:
            cursor = await db.execute("DELETE FROM sessions WHERE is_archived = 1")
        else:
            cursor = await db.execute("DELETE FROM sessions")
        deleted = cursor.rowcount
        await db.commit()
    return {"deleted_sessions": int(deleted or 0)}


@router.get("/workspace/agents-md")
async def get_workspace_agents_md() -> dict[str, Any]:
    """Read AGENTS.md from the workspace root (overridable via AI_CHAT_WORKSPACE_ROOT)."""
    path = _get_agents_md_path()
    exists = path.is_file()
    content = path.read_text(encoding="utf-8", errors="replace") if exists else ""
    return {"path": str(path), "exists": exists, "content": content}


@router.put("/workspace/agents-md")
async def save_workspace_agents_md(payload: AgentsMdUpdate) -> dict[str, Any]:
    """Write AGENTS.md inside the workspace root."""
    path = _get_agents_md_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(payload.content, encoding="utf-8")
    return {"path": str(path), "exists": True, "content": payload.content}


@router.post("/workspace/run-python")
async def run_workspace_python(payload: RunPythonRequest) -> dict[str, Any]:
    """Execute Python snippet in the isolated session sandbox for Canvas Console."""
    raw = await CodeInterpreterTool().execute(
        {"code": payload.code},
        context={"session_id": payload.session_id or "canvas"},
    )
    try:
        return json.loads(raw)
    except Exception:
        return {"exit_code": 1, "stdout": "", "stderr": raw, "images": [], "files": []}


@router.post("/import/workspace")
async def import_workspace(payload: dict[str, Any]) -> dict[str, int]:
    """Idempotently import exported presets, projects, memories, and plugins."""
    counts = {"presets": 0, "projects": 0, "memories": 0, "plugins": 0}
    async with get_db() as db:
        for p in payload.get("projects") or []:
            await db.execute(
                """
                INSERT OR IGNORE INTO projects (id, name, description, system_prompt, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?)
                """,
                (p["id"], p["name"], p.get("description", ""), p.get("system_prompt", ""), p["created_at"], p["updated_at"]),
            )
            counts["projects"] += 1
        for pr in payload.get("presets") or []:
            await db.execute(
                """
                INSERT OR IGNORE INTO presets (
                    id, name, description, system_prompt, default_temperature,
                    provider_id, model, starter_prompts_json, enabled_tools_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pr["id"], pr["name"], pr.get("description", ""), pr["system_prompt"],
                    pr.get("default_temperature", 0.7), pr.get("provider_id"), pr.get("model"),
                    pr.get("starter_prompts_json", "[]"), pr.get("enabled_tools_json", "[]"),
                    pr["created_at"], pr["updated_at"],
                ),
            )
            counts["presets"] += 1
        for m in payload.get("memories") or []:
            await db.execute(
                """
                INSERT OR IGNORE INTO memories (id, content, category, source_session_id, is_enabled, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?)
                """,
                (m["id"], m["content"], m.get("category", "general"), m.get("source_session_id"), m.get("is_enabled", 1), m["created_at"], m["updated_at"]),
            )
            counts["memories"] += 1
        for pl in payload.get("plugins") or []:
            await db.execute(
                """
                INSERT OR IGNORE INTO plugins (id, name, plugin_type, description, config_json, is_enabled, requires_confirmation, created_at, updated_at)
                VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    pl["id"], pl["name"], pl["plugin_type"], pl.get("description", ""),
                    pl.get("config_json", "{}"), pl.get("is_enabled", 1),
                    pl.get("requires_confirmation", 0), pl["created_at"], pl["updated_at"],
                ),
            )
            counts["plugins"] += 1
        await db.commit()
    return counts
