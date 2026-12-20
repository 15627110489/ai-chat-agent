"""Automations CRUD and manual execution routes."""

from __future__ import annotations

import uuid
from typing import Any

from fastapi import APIRouter, HTTPException, Response, status
from pydantic import BaseModel, Field

from app.db import get_db, utc_now_iso
from app.services.automation_service import run_automation_now

router = APIRouter(prefix="/api/automations", tags=["automations"])


class AutomationCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=120)
    prompt: str = Field(..., min_length=1, max_length=4000)
    project_id: str | None = None
    provider_id: str | None = None
    model: str | None = None
    interval_minutes: int = Field(default=60, ge=1, le=10080)
    enabled: bool = True


class AutomationUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=120)
    prompt: str | None = Field(default=None, min_length=1, max_length=4000)
    project_id: str | None = None
    provider_id: str | None = None
    model: str | None = None
    interval_minutes: int | None = Field(default=None, ge=1, le=10080)
    enabled: bool | None = None


def _row_to_dict(row: dict[str, Any]) -> dict[str, Any]:
    return {
        "id": row["id"],
        "name": row["name"],
        "prompt": row["prompt"],
        "project_id": row.get("project_id"),
        "provider_id": row.get("provider_id"),
        "model": row.get("model"),
        "interval_minutes": int(row.get("interval_minutes") or 60),
        "enabled": bool(row.get("enabled", 1)),
        "last_run_at": row.get("last_run_at"),
        "last_session_id": row.get("last_session_id"),
        "last_status": row.get("last_status") or "idle",
        "created_at": row["created_at"],
        "updated_at": row["updated_at"],
    }


@router.get("")
async def list_automations() -> list[dict[str, Any]]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM automations ORDER BY updated_at DESC")
        rows = await cursor.fetchall()
    return [_row_to_dict(dict(r)) for r in rows]


@router.post("", status_code=status.HTTP_201_CREATED)
async def create_automation(payload: AutomationCreate) -> dict[str, Any]:
    aid = str(uuid.uuid4())
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO automations (
                id, name, prompt, project_id, provider_id, model,
                interval_minutes, enabled, last_run_at, last_session_id, last_status,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, 'idle', ?, ?)
            """,
            (
                aid,
                payload.name.strip(),
                payload.prompt.strip(),
                payload.project_id,
                payload.provider_id,
                payload.model,
                payload.interval_minutes,
                1 if payload.enabled else 0,
                now,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM automations WHERE id = ?", (aid,))
        row = await cursor.fetchone()
    return _row_to_dict(dict(row))


@router.put("/{automation_id}")
async def update_automation(automation_id: str, payload: AutomationUpdate) -> dict[str, Any]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM automations WHERE id = ?", (automation_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Automation not found")
        cur = dict(existing)
        fields = payload.model_fields_set
        name = payload.name.strip() if "name" in fields and payload.name is not None else cur["name"]
        prompt = payload.prompt.strip() if "prompt" in fields and payload.prompt is not None else cur["prompt"]
        project_id = payload.project_id if "project_id" in fields else cur.get("project_id")
        provider_id = payload.provider_id if "provider_id" in fields else cur.get("provider_id")
        model = payload.model if "model" in fields else cur.get("model")
        interval = (
            payload.interval_minutes
            if "interval_minutes" in fields and payload.interval_minutes is not None
            else cur["interval_minutes"]
        )
        enabled = (
            (1 if payload.enabled else 0)
            if "enabled" in fields and payload.enabled is not None
            else cur["enabled"]
        )
        now = utc_now_iso()
        await db.execute(
            """
            UPDATE automations
            SET name = ?, prompt = ?, project_id = ?, provider_id = ?, model = ?,
                interval_minutes = ?, enabled = ?, updated_at = ?
            WHERE id = ?
            """,
            (name, prompt, project_id, provider_id, model, interval, enabled, now, automation_id),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM automations WHERE id = ?", (automation_id,))
        row = await cursor.fetchone()
    return _row_to_dict(dict(row))


@router.delete("/{automation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_automation(automation_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM automations WHERE id = ?", (automation_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Automation not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{automation_id}/run")
async def trigger_automation(automation_id: str) -> dict[str, Any]:
    try:
        return await run_automation_now(automation_id)
    except ValueError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc
