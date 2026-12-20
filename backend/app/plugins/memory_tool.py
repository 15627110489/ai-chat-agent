"""Built-in Agent Memory tool allowing the LLM to persist global or project-scoped facts."""

from __future__ import annotations

import json
from typing import Any

from app.plugins import ToolAdapter
from app.services import memory_service


class SaveMemoryTool(ToolAdapter):
    category = "memory"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "save_memory"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Save a durable fact or preference to long-term memory. "
                    "Use scope='project' for repo/project-specific facts, or scope='global' for cross-project user preferences."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "content": {
                            "type": "string",
                            "description": "Concise fact or preference to remember",
                        },
                        "category": {
                            "type": "string",
                            "description": "Category tag such as preference, profile, project, architecture, or general",
                            "default": "general",
                        },
                        "scope": {
                            "type": "string",
                            "enum": ["project", "global"],
                            "description": "Whether this memory applies only to the current project or globally",
                            "default": "project",
                        },
                    },
                    "required": ["content"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        content = str(arguments.get("content", "")).strip()
        if not content:
            return json.dumps({"error": "Memory content is empty"}, ensure_ascii=False)
        category = str(arguments.get("category", "general")).strip() or "general"
        scope = str(arguments.get("scope", "project")).strip().lower()
        ctx = context or {}
        session_id = ctx.get("session_id")
        project_id = ctx.get("project_id") if scope == "project" else None
        saved = await memory_service.add_memory(content, category, session_id, project_id=project_id)
        return json.dumps({"saved": True, "memory": saved}, ensure_ascii=False)
