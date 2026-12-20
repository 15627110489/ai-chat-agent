"""Progressive SKILL.md reader tool for Codex-style on-demand skill loading."""

from __future__ import annotations

import json
from typing import Any

from app.plugins import ToolAdapter
from app.services.workspace_context import read_skill_body


class ReadSkillTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "read_skill"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Read the full SKILL.md instructions for an available workspace skill on demand.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "name": {
                            "type": "string",
                            "description": "Skill name from <available_skills>",
                        },
                    },
                    "required": ["name"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        skill_name = str(arguments.get("name") or "").strip()
        if not skill_name:
            return json.dumps({"error": "Skill name is required"}, ensure_ascii=False)
        workspace_path = (context or {}).get("workspace_path") or ""
        result = read_skill_body(skill_name, workspace_path)
        return json.dumps(result, ensure_ascii=False)
