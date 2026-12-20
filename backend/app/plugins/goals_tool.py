"""Session Goals / Tasks management tool (Codex goals equivalent)."""

from __future__ import annotations

import json
import uuid
from typing import Any

from app.db import get_db, utc_now_iso
from app.plugins import ToolAdapter


class ManageGoalsTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "manage_goals"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Read or update the active session's multi-step Goals / Tasks checklist "
                    "(statuses: pending, in_progress, done)."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "action": {
                            "type": "string",
                            "enum": ["get", "set"],
                            "default": "set",
                        },
                        "goals": {
                            "type": "array",
                            "items": {
                                "type": "object",
                                "properties": {
                                    "id": {"type": "string"},
                                    "title": {"type": "string"},
                                    "status": {
                                        "type": "string",
                                        "enum": ["pending", "in_progress", "done"],
                                    },
                                },
                                "required": ["title", "status"],
                            },
                        },
                    },
                    "required": ["action"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        session_id = (context or {}).get("session_id")
        if not session_id:
            return json.dumps({"error": "No active session"}, ensure_ascii=False)

        action = str(arguments.get("action") or "get").lower()
        async with get_db() as db:
            if action == "set":
                raw_goals = arguments.get("goals") or []
                normalized = [
                    {
                        "id": str(g.get("id") or uuid.uuid4().hex[:8]),
                        "title": str(g.get("title") or "").strip(),
                        "status": g.get("status") if g.get("status") in ("pending", "in_progress", "done") else "pending",
                    }
                    for g in raw_goals
                    if isinstance(g, dict) and str(g.get("title") or "").strip()
                ]
                await db.execute(
                    "UPDATE sessions SET goals_json = ?, updated_at = ? WHERE id = ?",
                    (json.dumps(normalized, ensure_ascii=False), utc_now_iso(), session_id),
                )
                await db.commit()
                return json.dumps({"ok": True, "goals": normalized}, ensure_ascii=False)

            cursor = await db.execute("SELECT goals_json FROM sessions WHERE id = ?", (session_id,))
            row = await cursor.fetchone()
            goals = json.loads(row["goals_json"]) if row and row["goals_json"] else []
            return json.dumps({"goals": goals}, ensure_ascii=False)
