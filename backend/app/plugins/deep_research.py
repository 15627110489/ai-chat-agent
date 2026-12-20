"""Deep Research built-in plugin: parallel multi-query search + page extraction -> structured sources."""

from __future__ import annotations

import asyncio
import json
from typing import Any

from app.plugins import ToolAdapter
from app.plugins.web_search import FetchWebpageTool, WebSearchTool


class DeepResearchTool(ToolAdapter):
    category = "research"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "deep_research"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Perform multi-query deep web research on a topic: runs parallel searches across sub-queries, "
                    "fetches top source pages, and returns deduplicated numbered sources for a comprehensive cited report."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "topic": {"type": "string", "description": "Main research topic or question"},
                        "sub_queries": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "2 to 4 focused search queries covering different angles of the topic",
                        },
                        "max_pages": {
                            "type": "integer",
                            "description": "Maximum number of top pages to fetch full text from (1-5)",
                            "default": 3,
                        },
                    },
                    "required": ["topic"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        topic = str(arguments.get("topic") or "").strip()
        if not topic:
            return json.dumps({"error": "Research topic is required"}, ensure_ascii=False)

        raw_queries = arguments.get("sub_queries") or []
        queries = [str(q).strip() for q in raw_queries if str(q).strip()][:4]
        if not queries:
            queries = [topic, f"{topic} architecture OR analysis", f"{topic} best practices 2025 2026"]

        max_pages = max(1, min(5, int(arguments.get("max_pages") or 3)))
        search_tool = WebSearchTool()
        fetch_tool = FetchWebpageTool()

        search_raws = await asyncio.gather(
            *(search_tool.execute({"query": q, "max_results": 4}, context=context) for q in queries),
            return_exceptions=True,
        )

        results: list[dict[str, Any]] = []
        seen_urls: set[str] = set()
        for raw in search_raws:
            if isinstance(raw, Exception):
                continue
            try:
                parsed = json.loads(str(raw))
            except json.JSONDecodeError:
                continue
            for item in parsed.get("results") or []:
                url = str(item.get("url") or "").strip()
                if not url or url in seen_urls:
                    continue
                seen_urls.add(url)
                results.append(
                    {
                        "index": len(results) + 1,
                        "title": item.get("title") or url,
                        "url": url,
                        "snippet": item.get("snippet") or "",
                    }
                )
                if len(results) >= 10:
                    break
            if len(results) >= 10:
                break

        pages_to_fetch = results[:max_pages]
        fetched_pages: list[dict[str, Any]] = []
        if pages_to_fetch:
            fetch_raws = await asyncio.gather(
                *(fetch_tool.execute({"url": r["url"]}, context=context) for r in pages_to_fetch),
                return_exceptions=True,
            )
            for item, fraw in zip(pages_to_fetch, fetch_raws):
                if isinstance(fraw, Exception):
                    continue
                try:
                    fp = json.loads(str(fraw))
                except json.JSONDecodeError:
                    continue
                if fp.get("content"):
                    fetched_pages.append(
                        {
                            "index": item["index"],
                            "title": item["title"],
                            "url": item["url"],
                            "excerpt": str(fp["content"])[:4000],
                        }
                    )

        return json.dumps(
            {
                "topic": topic,
                "queries": queries,
                "results": results,
                "fetched_pages": fetched_pages,
                "report_guidance": (
                    "请基于以上编号来源撰写结构化深度研究报告（含执行摘要、核心发现、对比分析与结论），"
                    "在事实后使用 [1]、[2] 标注引用。"
                ),
            },
            ensure_ascii=False,
        )
