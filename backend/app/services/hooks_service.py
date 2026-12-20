"""Codex-compatible Hooks lifecycle engine (PreToolUse, PostToolUse, Stop)."""

from __future__ import annotations

import asyncio
import json
import os
import re
import subprocess
import sys
from pathlib import Path
from typing import Any

from app.db import get_db, utc_now_iso

HOOKS_SETTING_KEY = "hooks_config"


async def get_global_hooks() -> list[dict[str, Any]]:
    async with get_db() as db:
        cursor = await db.execute(
            "SELECT value_json FROM settings WHERE key = ?", (HOOKS_SETTING_KEY,)
        )
        row = await cursor.fetchone()
    if not row:
        return []
    try:
        data = json.loads(row["value_json"])
        return data if isinstance(data, list) else []
    except Exception:
        return []


async def save_global_hooks(hooks: list[dict[str, Any]]) -> list[dict[str, Any]]:
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO settings (key, value_json, updated_at)
            VALUES (?, ?, ?)
            ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json, updated_at = excluded.updated_at
            """,
            (HOOKS_SETTING_KEY, json.dumps(hooks, ensure_ascii=False), now),
        )
        await db.commit()
    return hooks


def _load_workspace_hooks(workspace_path: str) -> list[dict[str, Any]]:
    if not workspace_path:
        return []
    cfg_path = Path(workspace_path) / ".codex" / "hooks.json"
    if not cfg_path.is_file():
        return []
    try:
        data = json.loads(cfg_path.read_text(encoding="utf-8", errors="replace"))
        return data if isinstance(data, list) else data.get("hooks", [])
    except Exception:
        return []


def _matches(matcher: str, tool_name: str) -> bool:
    m = (matcher or "*").strip()
    if not m or m == "*":
        return True
    try:
        return bool(re.search(m, tool_name))
    except re.error:
        return m.lower() in tool_name.lower()


async def run_hooks(
    event: str,
    payload: dict[str, Any],
    workspace_path: str = "",
) -> dict[str, Any]:
    """Run matching enabled hooks for event ('PreToolUse' | 'PostToolUse' | 'Stop')."""
    all_hooks = await get_global_hooks() + _load_workspace_hooks(workspace_path)
    tool_name = str(payload.get("tool_name") or "")
    matching = [
        h
        for h in all_hooks
        if isinstance(h, dict)
        and h.get("enabled", True)
        and h.get("event") == event
        and h.get("command")
        and (event in ("Stop", "SessionStart", "PreCompact", "UserPromptSubmit") or _matches(str(h.get("matcher") or "*"), tool_name))
    ]
    if not matching:
        return {"blocked": False, "results": []}

    cwd = workspace_path if (workspace_path and Path(workspace_path).is_dir()) else None
    results: list[dict[str, Any]] = []
    blocked = False
    block_reason = ""

    for hook in matching:
        cmd = str(hook["command"]).strip()
        timeout = max(1, min(30, int(hook.get("timeout_sec") or 10)))
        env = os.environ.copy()
        env["HOOK_EVENT"] = event
        env["HOOK_TOOL_NAME"] = tool_name
        env["HOOK_PAYLOAD_JSON"] = json.dumps(payload, ensure_ascii=False)[:8000]

        def _run_sync() -> tuple[int, str, str]:
            try:
                if sys.platform == "win32":
                    cp = subprocess.run(
                        ["powershell.exe", "-NoProfile", "-Command", cmd],
                        cwd=cwd,
                        env=env,
                        capture_output=True,
                        timeout=timeout,
                    )
                else:
                    cp = subprocess.run(
                        cmd,
                        shell=True,
                        cwd=cwd,
                        env=env,
                        capture_output=True,
                        timeout=timeout,
                    )
                return (
                    int(cp.returncode),
                    cp.stdout.decode("utf-8", errors="replace").strip()[:1000],
                    cp.stderr.decode("utf-8", errors="replace").strip()[:1000],
                )
            except subprocess.TimeoutExpired:
                return -1, "", f"Hook timed out after {timeout}s"

        rc, out_s, err_s = await asyncio.to_thread(_run_sync)

        results.append(
            {
                "id": hook.get("id") or hook.get("name") or cmd[:24],
                "event": event,
                "exit_code": rc,
                "stdout": out_s,
                "stderr": err_s,
            }
        )
        if event == "PreToolUse" and rc != 0:
            blocked = True
            block_reason = err_s or out_s or f"Blocked by PreToolUse hook (exit {rc})"
            break

    return {"blocked": blocked, "reason": block_reason, "results": results}
