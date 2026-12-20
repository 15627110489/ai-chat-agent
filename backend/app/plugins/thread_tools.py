"""Cross-thread orchestration tools (Codex codex-app-tools: search_threads, handoff_thread)."""

from __future__ import annotations

import json
import uuid
from typing import Any

from app.db import get_db, utc_now_iso
from app.plugins import ToolAdapter


class SearchThreadsTool(ToolAdapter):
    category = "threads"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "search_threads"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Search past conversation threads and messages by keyword to recall prior decisions or context.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Keyword or phrase to search"},
                        "limit": {"type": "integer", "default": 6},
                    },
                    "required": ["query"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        query = str(arguments.get("query") or "").strip()
        if not query:
            return json.dumps({"error": "query is required"}, ensure_ascii=False)
        limit = max(1, min(15, int(arguments.get("limit") or 6)))
        like = f"%{query}%"
        async with get_db() as db:
            cursor = await db.execute(
                """
                SELECT m.session_id, s.title, m.role, m.content, m.created_at
                FROM messages m
                JOIN sessions s ON s.id = m.session_id
                WHERE m.content LIKE ? OR s.title LIKE ?
                ORDER BY m.created_at DESC
                LIMIT ?
                """,
                (like, like, limit),
            )
            rows = await cursor.fetchall()
        hits = [
            {
                "session_id": r["session_id"],
                "title": r["title"],
                "role": r["role"],
                "snippet": (r["content"] or "")[:280],
                "created_at": r["created_at"],
            }
            for r in rows
        ]
        return json.dumps({"query": query, "matches": hits}, ensure_ascii=False)


class HandoffThreadTool(ToolAdapter):
    category = "threads"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "handoff_thread"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Create a clean successor conversation thread with a compacted handoff summary and next steps "
                    "(Codex thread handoff)."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "title": {"type": "string", "description": "Title for the new successor thread"},
                        "summary": {"type": "string", "description": "Compact summary of completed work & context"},
                        "next_steps": {"type": "string", "description": "Clear next steps for the new thread"},
                    },
                    "required": ["title", "summary"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        title = str(arguments.get("title") or "Handoff Thread").strip()[:200]
        summary = str(arguments.get("summary") or "").strip()
        next_steps = str(arguments.get("next_steps") or "").strip()
        ctx = context or {}
        project_id = ctx.get("project_id")
        provider = ctx.get("provider") or {}
        model = ctx.get("model")

        new_sid = str(uuid.uuid4())
        now = utc_now_iso()
        handoff_block = f"## Handoff Summary\n{summary}" + (
            f"\n\n## Next Steps\n{next_steps}" if next_steps else ""
        )
        async with get_db() as db:
            await db.execute(
                """
                INSERT INTO sessions (
                    id, title, provider_id, model, system_prompt, temperature,
                    project_id, is_pinned, is_archived, active_leaf_id, compacted_summary,
                    goals_json, created_at, updated_at
                ) VALUES (?, ?, ?, ?, '', 0.7, ?, 0, 0, NULL, ?, '[]', ?, ?)
                """,
                (new_sid, title, provider.get("id"), model, project_id, handoff_block, now, now),
            )
            await db.commit()
        return json.dumps({"created": True, "session_id": new_sid, "title": title}, ensure_ascii=False)
