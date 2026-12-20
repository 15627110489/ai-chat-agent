"""Built-in Web Search (Tavily optional + DDGS multi-engine zero-key) and Webpage Reader tools."""

from __future__ import annotations

import asyncio
import html
import json
import re
from typing import Any

import httpx

from app.db import get_db
from app.plugins import ToolAdapter

_TAG_RE = re.compile(r"<[^>]+>")
_SCRIPT_STYLE_RE = re.compile(r"<(script|style|noscript)[^>]*>.*?</\1>", re.S | re.I)


def _strip_html(raw: str) -> str:
    cleaned = _SCRIPT_STYLE_RE.sub(" ", raw)
    cleaned = _TAG_RE.sub(" ", cleaned)
    cleaned = html.unescape(cleaned)
    return re.sub(r"\s+", " ", cleaned).strip()


async def _get_search_settings() -> dict[str, Any]:
    async with get_db() as db:
        cursor = await db.execute("SELECT value_json FROM settings WHERE key = 'web_search'")
        row = await cursor.fetchone()
    if not row:
        return {}
    try:
        return json.loads(row["value_json"])
    except Exception:
        return {}


def _ddgs_search_sync(query: str, max_results: int) -> list[dict[str, str]]:
    from ddgs import DDGS

    raw = list(DDGS().text(query, max_results=max_results))
    return [
        {
            "title": str(r.get("title") or ""),
            "url": str(r.get("href") or r.get("link") or ""),
            "snippet": str(r.get("body") or r.get("snippet") or "")[:400],
        }
        for r in raw
        if r.get("href") or r.get("link")
    ]


class WebSearchTool(ToolAdapter):
    category = "web_search"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "web_search"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Search the internet for up-to-date information, news, docs, or facts. Returns titles, URLs, and snippets.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Search query keywords"},
                        "max_results": {
                            "type": "integer",
                            "description": "Maximum number of results (1-8)",
                            "default": 5,
                        },
                    },
                    "required": ["query"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        query = str(arguments.get("query", "")).strip()
        if not query:
            return json.dumps({"error": "Empty search query"}, ensure_ascii=False)
        max_results = min(max(int(arguments.get("max_results", 5)), 1), 8)

        cfg = await _get_search_settings()
        tavily_key = (cfg.get("tavily_api_key") or "").strip()

        if tavily_key:
            try:
                async with httpx.AsyncClient(timeout=15, follow_redirects=True) as client:
                    res = await client.post(
                        "https://api.tavily.com/search",
                        json={"api_key": tavily_key, "query": query, "max_results": max_results},
                    )
                    res.raise_for_status()
                    data = res.json()
                    results = [
                        {
                            "title": r.get("title", ""),
                            "url": r.get("url", ""),
                            "snippet": r.get("content", "")[:400],
                        }
                        for r in data.get("results", [])[:max_results]
                    ]
                    if results:
                        return json.dumps({"query": query, "results": results}, ensure_ascii=False)
            except Exception:
                pass

        try:
            results = await asyncio.to_thread(_ddgs_search_sync, query, max_results)
            return json.dumps({"query": query, "results": results}, ensure_ascii=False)
        except Exception as exc:
            return json.dumps(
                {"query": query, "results": [], "error": f"Search failed: {exc}"},
                ensure_ascii=False,
            )


class FetchWebpageTool(ToolAdapter):
    category = "web_search"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "fetch_webpage"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Fetch and extract main readable text from a webpage URL.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "url": {"type": "string", "description": "HTTP/HTTPS URL to fetch"},
                    },
                    "required": ["url"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        url = str(arguments.get("url", "")).strip()
        if not (url.startswith("http://") or url.startswith("https://")):
            return json.dumps({"error": "URL must start with http:// or https://"}, ensure_ascii=False)
        try:
            async with httpx.AsyncClient(
                timeout=15,
                follow_redirects=True,
                headers={"User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36"},
            ) as client:
                res = await client.get(url)
                res.raise_for_status()
                text = _strip_html(res.text)[:12_000]
                return json.dumps({"url": url, "content": text}, ensure_ascii=False)
        except Exception as exc:
            return json.dumps({"url": url, "error": str(exc)}, ensure_ascii=False)
