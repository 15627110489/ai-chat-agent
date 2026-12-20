"""Unified ToolAdapter interface and registry for built-in, workspace, OpenAPI, MCP, and local Python tools."""

from __future__ import annotations

import json
from abc import ABC, abstractmethod
from typing import Any

from app.db import get_db


class ToolAdapter(ABC):
    """Unified tool adapter interface for Agent tool calling."""

    requires_confirmation: bool = False
    category: str = "builtin"

    @property
    @abstractmethod
    def name(self) -> str:
        """Unique tool identifier exposed to the LLM."""

    @abstractmethod
    def get_schema(self) -> dict[str, Any]:
        """Return OpenAI-compatible function/tool JSON schema."""

    @abstractmethod
    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        """Execute the tool with parsed arguments and return text/JSON output."""


async def load_active_tools(
    enabled_tool_keys: list[str],
    provider_supports_tools: bool = True,
    approval_mode: str = "ask",
) -> dict[str, ToolAdapter]:
    """Assemble active ToolAdapter map respecting approval_mode ('ask' | 'auto' | 'read_only')."""
    if not provider_supports_tools:
        return {}

    from app.plugins.code_interpreter import CodeInterpreterTool
    from app.plugins.deep_research import DeepResearchTool
    from app.plugins.git_tools import GitCommitTool, GitDiffTool, GitLogTool, GitStatusTool
    from app.plugins.goals_tool import ManageGoalsTool
    from app.plugins.image_gen_tool import GenerateImageTool
    from app.plugins.local_loader import discover_local_tools
    from app.plugins.mcp_adapter import load_mcp_tools
    from app.plugins.memory_tool import SaveMemoryTool
    from app.plugins.openapi_adapter import load_openapi_tools
    from app.plugins.skill_tool import ReadSkillTool
    from app.plugins.subagent_tool import DelegateSubagentTool
    from app.plugins.thread_tools import HandoffThreadTool, SearchThreadsTool
    from app.plugins.visualize_tool import VisualizeDataTool
    from app.plugins.web_search import FetchWebpageTool, WebSearchTool
    from app.plugins.workspace_tools import (
        EditFileTool,
        ListDirTool,
        ReadFileTool,
        RunCommandTool,
        SearchFilesTool,
        WriteFileTool,
    )

    tools: dict[str, ToolAdapter] = {}
    enabled_set = set(enabled_tool_keys)

    if "workspace" in enabled_set:
        for t in (
            ListDirTool(),
            ReadFileTool(),
            SearchFilesTool(),
            ReadSkillTool(),
            ManageGoalsTool(),
            VisualizeDataTool(),
            SearchThreadsTool(),
            HandoffThreadTool(),
            GitStatusTool(),
            GitDiffTool(),
            GitLogTool(),
        ):
            tools[t.name] = t
        if approval_mode != "read_only":
            wf = WriteFileTool()
            ef = EditFileTool()
            rc = RunCommandTool()
            gc = GitCommitTool()
            wf.requires_confirmation = approval_mode == "ask"
            ef.requires_confirmation = approval_mode == "ask"
            rc.requires_confirmation = approval_mode == "ask"
            gc.requires_confirmation = approval_mode == "ask"
            tools[wf.name] = wf
            tools[ef.name] = ef
            tools[rc.name] = rc
            tools[gc.name] = gc

    if "web_search" in enabled_set:
        ws = WebSearchTool()
        fw = FetchWebpageTool()
        dr = DeepResearchTool()
        tools[ws.name] = ws
        tools[fw.name] = fw
        tools[dr.name] = dr

    if "subagent" in enabled_set or "workspace" in enabled_set:
        sa = DelegateSubagentTool()
        tools[sa.name] = sa

    if "code_interpreter" in enabled_set and approval_mode != "read_only":
        ci = CodeInterpreterTool()
        ci.requires_confirmation = approval_mode == "ask"
        tools[ci.name] = ci

    if "image_gen" in enabled_set:
        ig = GenerateImageTool()
        tools[ig.name] = ig

    if "memory" in enabled_set:
        mt = SaveMemoryTool()
        tools[mt.name] = mt

    if "plugins" in enabled_set or any(k.startswith("plugin:") for k in enabled_set):
        async with get_db() as db:
            cursor = await db.execute("SELECT * FROM plugins WHERE is_enabled = 1")
            rows = await cursor.fetchall()

        for row in rows:
            p = dict(row)
            p_key = f"plugin:{p['id']}"
            if "plugins" not in enabled_set and p_key not in enabled_set:
                continue
            cfg = json.loads(p.get("config_json") or "{}")
            req_confirm = False if approval_mode == "auto" else bool(p.get("requires_confirmation", 0))

            if p["plugin_type"] == "openapi":
                for adapter in load_openapi_tools(p["name"], cfg, req_confirm):
                    tools[adapter.name] = adapter
            elif p["plugin_type"] in ("mcp_stdio", "mcp_sse"):
                for adapter in await load_mcp_tools(
                    p["id"], p["name"], p["plugin_type"], cfg, req_confirm
                ):
                    tools[adapter.name] = adapter
            elif p["plugin_type"] == "local_python":
                for adapter in discover_local_tools(req_confirm):
                    tools[adapter.name] = adapter

    return tools
