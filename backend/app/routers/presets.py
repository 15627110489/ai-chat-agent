"""Enhanced Role Preset (Custom GPTs) CRUD routes."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, HTTPException, Response, status

from app.db import get_db, utc_now_iso
from app.schemas import PresetCreate, PresetResponse, PresetUpdate

router = APIRouter(prefix="/api/presets", tags=["presets"])


@router.get("", response_model=list[PresetResponse])
async def list_presets() -> list[PresetResponse]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM presets ORDER BY updated_at DESC")
        rows = await cursor.fetchall()
    return [PresetResponse.from_row(dict(row)) for row in rows]


@router.post("", response_model=PresetResponse, status_code=status.HTTP_201_CREATED)
async def create_preset(payload: PresetCreate) -> PresetResponse:
    preset_id = str(uuid.uuid4())
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO presets (
                id, name, description, system_prompt, default_temperature,
                provider_id, model, starter_prompts_json, enabled_tools_json,
                created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                preset_id,
                payload.name,
                payload.description.strip(),
                payload.system_prompt,
                payload.default_temperature,
                payload.provider_id,
                payload.model,
                json.dumps(payload.starter_prompts, ensure_ascii=False),
                json.dumps(payload.enabled_tools, ensure_ascii=False),
                now,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM presets WHERE id = ?", (preset_id,))
        row = await cursor.fetchone()
    return PresetResponse.from_row(dict(row))


@router.put("/{preset_id}", response_model=PresetResponse)
async def update_preset(preset_id: str, payload: PresetUpdate) -> PresetResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM presets WHERE id = ?", (preset_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Preset not found")

        current = dict(existing)
        fields = payload.model_fields_set
        name = payload.name if payload.name is not None else current["name"]
        description = (
            payload.description.strip()
            if payload.description is not None
            else current["description"]
        )
        system_prompt = (
            payload.system_prompt
            if payload.system_prompt is not None
            else current["system_prompt"]
        )
        default_temperature = (
            payload.default_temperature
            if payload.default_temperature is not None
            else current["default_temperature"]
        )
        provider_id = payload.provider_id if "provider_id" in fields else current.get("provider_id")
        model = payload.model if "model" in fields else current.get("model")
        starter_prompts_json = (
            json.dumps(payload.starter_prompts, ensure_ascii=False)
            if payload.starter_prompts is not None
            else current.get("starter_prompts_json", "[]")
        )
        enabled_tools_json = (
            json.dumps(payload.enabled_tools, ensure_ascii=False)
            if payload.enabled_tools is not None
            else current.get("enabled_tools_json", "[]")
        )
        now = utc_now_iso()

        await db.execute(
            """
            UPDATE presets
            SET name = ?, description = ?, system_prompt = ?, default_temperature = ?,
                provider_id = ?, model = ?, starter_prompts_json = ?, enabled_tools_json = ?,
                updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                description,
                system_prompt,
                default_temperature,
                provider_id,
                model,
                starter_prompts_json,
                enabled_tools_json,
                now,
                preset_id,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM presets WHERE id = ?", (preset_id,))
        updated = await cursor.fetchone()
    return PresetResponse.from_row(dict(updated))


@router.delete("/{preset_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_preset(preset_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM presets WHERE id = ?", (preset_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Preset not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
