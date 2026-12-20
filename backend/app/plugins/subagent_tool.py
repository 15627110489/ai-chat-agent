"""Subagent delegation tool (Codex multi_agent_v2 / codex-app-tools equivalent)."""

from __future__ import annotations

import json
from typing import Any

from app.plugins import ToolAdapter
from app.plugins.git_tools import GitDiffTool, GitLogTool, GitStatusTool
from app.plugins.web_search import WebSearchTool
from app.plugins.workspace_tools import ListDirTool, ReadFileTool, SearchFilesTool
from app.services import llm_router

MAX_SUBAGENT_ROUNDS = 3


class DelegateSubagentTool(ToolAdapter):
    category = "multi_agent"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "delegate_subagent"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Spawn an isolated read-only subagent to investigate a focused codebase or research subtask "
                    "and return a concise summary without polluting the main thread."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "role": {
                            "type": "string",
                            "description": "Short role label such as 'Codebase Researcher' or 'Git Reviewer'",
                            "default": "Research Subagent",
                        },
                        "task": {
                            "type": "string",
                            "description": "Clear, self-contained task description and expected output format",
                        },
                    },
                    "required": ["task"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        task = str(arguments.get("task") or "").strip()
        role = str(arguments.get("role") or "Research Subagent").strip()
        if not task:
            return json.dumps({"error": "Subagent task is required"}, ensure_ascii=False)

        ctx = context or {}
        provider = ctx.get("provider")
        model = ctx.get("model")
        if not provider or not model:
            return json.dumps({"error": "No active provider/model available for subagent"}, ensure_ascii=False)

        sub_tools: dict[str, ToolAdapter] = {
            t.name: t
            for t in (
                ListDirTool(),
                ReadFileTool(),
                SearchFilesTool(),
                GitStatusTool(),
                GitDiffTool(),
                GitLogTool(),
                WebSearchTool(),
            )
        }
        tool_schemas = [t.get_schema() for t in sub_tools.values()]

        messages: list[dict[str, Any]] = [
            {
                "role": "system",
                "content": (
                    f"你是被主 Agent 委派的只读子智能体（角色：{role}）。"
                    "请使用只读工具高效调查问题，并在最后输出精炼、准确、带文件路径依据的结论。"
                ),
            },
            {"role": "user", "content": task},
        ]

        final_text = ""
        steps_taken: list[str] = []

        for _ in range(MAX_SUBAGENT_ROUNDS):
            round_text: list[str] = []
            pending_calls: list[dict[str, Any]] = []
            async for ev in llm_router.stream_chat(
                provider=provider,
                model=model,
                messages=messages,
                temperature=0.3,
                tools=tool_schemas,
            ):
                if ev["type"] == "delta":
                    round_text.append(ev["content"])
                elif ev["type"] == "tool_calls_complete":
                    pending_calls = ev["tool_calls"]

            final_text = "".join(round_text).strip()
            if not pending_calls:
                break

            messages.append(
                {
                    "role": "assistant",
                    "content": final_text or None,
                    "tool_calls": pending_calls,
                }
            )
            for tc in pending_calls:
                cid = tc.get("id") or "sub_call"
                fn = (tc.get("function") or {}).get("name", "")
                raw_args = (tc.get("function") or {}).get("arguments", "{}")
                try:
                    parsed = json.loads(raw_args) if raw_args else {}
                except json.JSONDecodeError:
                    parsed = {}
                adapter = sub_tools.get(fn)
                if not adapter:
                    out = json.dumps({"error": f"Tool {fn} not allowed in read-only subagent"})
                else:
                    steps_taken.append(fn)
                    out = await adapter.execute(parsed, context=ctx)
                messages.append({"role": "tool", "tool_call_id": cid, "name": fn, "content": out})

        return json.dumps(
            {
                "role": role,
                "tools_used": steps_taken,
                "result": final_text or "(subagent returned empty response)",
            },
            ensure_ascii=False,
        )
