"""Built-in interactive data visualization tool (Codex visualize plugin equivalent)."""

from __future__ import annotations

import json
from typing import Any

from app.plugins import ToolAdapter


class VisualizeDataTool(ToolAdapter):
    category = "visualize"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "visualize_data"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Create an interactive chart (bar, line, pie) or filterable data table rendered in the user's "
                    "RightRail Outputs & Canvas panel."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "title": {"type": "string", "description": "Chart or table title"},
                        "chart_type": {
                            "type": "string",
                            "enum": ["bar", "line", "pie", "table"],
                            "default": "bar",
                        },
                        "labels": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Category/X-axis labels (for bar/line/pie)",
                        },
                        "values": {
                            "type": "array",
                            "items": {"type": "number"},
                            "description": "Numeric values corresponding to labels",
                        },
                        "unit": {"type": "string", "description": "Optional unit label (e.g. 'ms', '%', 'USD')"},
                        "columns": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Column headers (for table)",
                        },
                        "rows": {
                            "type": "array",
                            "items": {"type": "array", "items": {"type": "string"}},
                            "description": "Table rows matching columns",
                        },
                    },
                    "required": ["title", "chart_type"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        spec = {
            "artifact_type": "chart",
            "title": str(arguments.get("title") or "Data Visualization").strip(),
            "chart_type": arguments.get("chart_type") or "bar",
            "labels": arguments.get("labels") or [],
            "values": arguments.get("values") or [],
            "unit": str(arguments.get("unit") or ""),
            "columns": arguments.get("columns") or [],
            "rows": arguments.get("rows") or [],
        }
        return json.dumps(spec, ensure_ascii=False)
