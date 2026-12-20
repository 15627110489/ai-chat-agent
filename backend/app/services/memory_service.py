"""Persistent cross-session and project-isolated Memory service."""

from __future__ import annotations

import json
import uuid

from app.db import get_db, utc_now_iso


async def is_memory_globally_enabled() -> bool:
    async with get_db() as db:
        cursor = await db.execute("SELECT value_json FROM settings WHERE key = 'memory_enabled'")
        row = await cursor.fetchone()
    if not row:
        return True
    try:
        return bool(json.loads(row["value_json"]))
    except Exception:
        return True


async def get_active_memories_prompt(project_id: str | None = None) -> str:
    """Format enabled global + current-project memories into a concise system context block."""
    if not await is_memory_globally_enabled():
        return ""
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT content, category FROM memories
            WHERE is_enabled = 1 AND (project_id IS NULL OR project_id = '')
            ORDER BY updated_at DESC LIMIT 20
            """
        )
        global_rows = await cursor.fetchall()

        project_rows = []
        if project_id:
            cursor = await db.execute(
                """
                SELECT content, category FROM memories
                WHERE is_enabled = 1 AND project_id = ?
                ORDER BY updated_at DESC LIMIT 20
                """,
                (project_id,),
            )
            project_rows = await cursor.fetchall()

    if not global_rows and not project_rows:
        return ""

    blocks: list[str] = []
    if global_rows:
        lines = ["<global_memories>"]
        for row in global_rows:
            lines.append(f"- [{row['category']}] {row['content']}")
        lines.append("</global_memories>")
        blocks.append("\n".join(lines))

    if project_rows:
        lines = ["<project_memories>"]
        for row in project_rows:
            lines.append(f"- [{row['category']}] {row['content']}")
        lines.append("</project_memories>")
        blocks.append("\n".join(lines))

    return "\n\n".join(blocks)


async def add_memory(
    content: str,
    category: str = "general",
    source_session_id: str | None = None,
    project_id: str | None = None,
) -> dict:
    mem_id = str(uuid.uuid4())
    now = utc_now_iso()
    cleaned = content.strip()
    pid = project_id.strip() if isinstance(project_id, str) and project_id.strip() else None
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO memories (
                id, content, category, project_id, source_session_id, is_enabled, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, 1, ?, ?)
            """,
            (mem_id, cleaned, category.strip() or "general", pid, source_session_id, now, now),
        )
        await db.commit()
    return {
        "id": mem_id,
        "content": cleaned,
        "category": category.strip() or "general",
        "project_id": pid,
        "source_session_id": source_session_id,
        "is_enabled": True,
        "created_at": now,
        "updated_at": now,
    }
