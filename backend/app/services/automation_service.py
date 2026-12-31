"""Background Automations scheduler & executor (Codex deferred_executor / Automations)."""

from __future__ import annotations

import asyncio
import contextlib
import json
import uuid
from datetime import datetime, timezone
from typing import Any

from app.db import get_db, utc_now_iso
from app.schemas import ChatRequest
from app.services.chat_service import prepare_chat_turn, stream_chat_turn


def _parse_iso(ts: str | None) -> datetime | None:
    if not ts:
        return None
    try:
        return datetime.fromisoformat(ts.replace("Z", "+00:00"))
    except ValueError:
        return None


async def run_automation_now(automation_id: str) -> dict[str, Any]:
    """Execute an automation immediately into a new '[Auto] <name>' session."""
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM automations WHERE id = ?", (automation_id,))
        row = await cursor.fetchone()
        if not row:
            raise ValueError("Automation not found")
        auto = dict(row)

        provider_id = auto.get("provider_id")
        model = (auto.get("model") or "").strip()
        if not provider_id or not model:
            cursor = await db.execute(
                "SELECT id, models_json FROM providers WHERE is_enabled = 1 ORDER BY updated_at DESC LIMIT 1"
            )
            p_row = await cursor.fetchone()
            if p_row:
                models = json.loads(p_row["models_json"] or "[]")
                provider_id = p_row["id"]
                model = models[0] if models else ""

        now = utc_now_iso()
        session_id = str(uuid.uuid4())
        title = f"[Auto] {auto['name']}"[:200]
        await db.execute(
            """
            INSERT INTO sessions (
                id, title, provider_id, model, system_prompt, temperature,
                project_id, is_pinned, is_archived, active_leaf_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, '', 0.4, ?, 0, 0, NULL, ?, ?)
            """,
            (session_id, title, provider_id, model, auto.get("project_id"), now, now),
        )
        await db.commit()

    status_label = "completed"
    error_detail = ""
    if not provider_id or not model:
        status_label = "skipped:no_provider"
    else:
        try:
            req = ChatRequest(
                content=auto["prompt"],
                provider_id=provider_id,
                model=model,
                approval_mode="read_only",
            )
            turn = await prepare_chat_turn(session_id, req)
            async for frame in stream_chat_turn(turn):
                for line in str(frame).splitlines():
                    stripped = line.strip()
                    if not stripped.startswith("data:"):
                        continue
                    raw = stripped[5:].strip()
                    if not raw:
                        continue
                    try:
                        evt = json.loads(raw)
                    except json.JSONDecodeError:
                        continue
                    if isinstance(evt, dict) and evt.get("type") == "error":
                        msg = str(evt.get("message") or "Model execution error")
                        status_label = f"error:{msg[:120]}"
                        error_detail = msg
        except asyncio.CancelledError:
            status_label = "cancelled"
            finished_at = utc_now_iso()
            async with get_db() as db:
                await db.execute(
                    """
                    UPDATE automations
                    SET last_run_at = ?, last_session_id = ?, last_status = ?, updated_at = ?
                    WHERE id = ?
                    """,
                    (finished_at, session_id, status_label, finished_at, automation_id),
                )
                await db.commit()
            raise
        except Exception as exc:
            status_label = f"error:{str(exc)[:120]}"
            error_detail = str(exc)

    finished_at = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            UPDATE automations
            SET last_run_at = ?, last_session_id = ?, last_status = ?, updated_at = ?
            WHERE id = ?
            """,
            (finished_at, session_id, status_label, finished_at, automation_id),
        )
        await db.commit()

    return {
        "automation_id": automation_id,
        "session_id": session_id,
        "status": status_label,
        "error": error_detail or None,
        "last_run_at": finished_at,
    }


async def automation_scheduler_loop() -> None:
    """Periodic background loop polling due enabled automations every 30 seconds."""
    while True:
        try:
            await asyncio.sleep(30)
            now_dt = datetime.now(timezone.utc)
            async with get_db() as db:
                cursor = await db.execute("SELECT * FROM automations WHERE enabled = 1")
                rows = [dict(r) for r in await cursor.fetchall()]

            for auto in rows:
                interval_sec = max(60, int(auto.get("interval_minutes") or 60) * 60)
                last_dt = _parse_iso(auto.get("last_run_at"))
                if last_dt is None or (now_dt - last_dt).total_seconds() >= interval_sec:
                    with contextlib.suppress(Exception):
                        await run_automation_now(auto["id"])
        except asyncio.CancelledError:
            break
        except Exception:
            await asyncio.sleep(10)
