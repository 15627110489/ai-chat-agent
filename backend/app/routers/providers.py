"""Provider CRUD, connectivity testing, and remote model discovery routes."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, HTTPException, Response, status

from app.db import get_db, utc_now_iso
from app.schemas import (
    ProviderCreate,
    ProviderFetchModelsResponse,
    ProviderResponse,
    ProviderTestRequest,
    ProviderTestResponse,
    ProviderUpdate,
)
from app.services.llm_router import fetch_provider_models, test_provider_connection

router = APIRouter(prefix="/api/providers", tags=["providers"])


@router.get("", response_model=list[ProviderResponse])
async def list_providers() -> list[ProviderResponse]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM providers ORDER BY created_at ASC")
        rows = await cursor.fetchall()
    return [ProviderResponse.from_row(dict(row)) for row in rows]


@router.post("", response_model=ProviderResponse, status_code=status.HTTP_201_CREATED)
async def create_provider(payload: ProviderCreate) -> ProviderResponse:
    provider_id = str(uuid.uuid4())
    now = utc_now_iso()
    models_json = json.dumps(payload.models, ensure_ascii=False)

    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO providers (
                id, name, provider_type, base_url, api_key,
                models_json, supports_tools, is_enabled, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                provider_id,
                payload.name,
                payload.provider_type,
                payload.base_url,
                payload.api_key.strip(),
                models_json,
                1 if payload.supports_tools else 0,
                1 if payload.is_enabled else 0,
                now,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
        row = await cursor.fetchone()

    return ProviderResponse.from_row(dict(row))


@router.put("/{provider_id}", response_model=ProviderResponse)
async def update_provider(provider_id: str, payload: ProviderUpdate) -> ProviderResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Provider not found")

        current = dict(existing)
        name = payload.name if payload.name is not None else current["name"]
        provider_type = (
            payload.provider_type if payload.provider_type is not None else current["provider_type"]
        )
        base_url = payload.base_url if payload.base_url is not None else current["base_url"]

        if payload.api_key is not None and payload.api_key.strip() != "":
            api_key = payload.api_key.strip()
        else:
            api_key = current["api_key"]

        models_json = (
            json.dumps(payload.models, ensure_ascii=False)
            if payload.models is not None
            else current["models_json"]
        )
        supports_tools = (
            (1 if payload.supports_tools else 0)
            if payload.supports_tools is not None
            else current["supports_tools"]
        )
        is_enabled = (
            (1 if payload.is_enabled else 0)
            if payload.is_enabled is not None
            else current["is_enabled"]
        )
        now = utc_now_iso()

        await db.execute(
            """
            UPDATE providers
            SET name = ?, provider_type = ?, base_url = ?, api_key = ?,
                models_json = ?, supports_tools = ?, is_enabled = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                name,
                provider_type,
                base_url,
                api_key,
                models_json,
                supports_tools,
                is_enabled,
                now,
                provider_id,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
        updated = await cursor.fetchone()

    return ProviderResponse.from_row(dict(updated))


@router.delete("/{provider_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_provider(provider_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM providers WHERE id = ?", (provider_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Provider not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/{provider_id}/test", response_model=ProviderTestResponse)
async def test_provider(
    provider_id: str,
    payload: ProviderTestRequest | None = None,
) -> ProviderTestResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Provider not found")

    provider = dict(row)
    models = json.loads(provider.get("models_json") or "[]")
    target_model = (payload.model.strip() if payload and payload.model else "") or (
        models[0] if models else ""
    )
    if not target_model:
        raise HTTPException(
            status_code=400,
            detail="No model specified and provider has no configured models",
        )

    result = await test_provider_connection(provider, target_model)
    return ProviderTestResponse(**result)


@router.post("/{provider_id}/fetch-models", response_model=ProviderFetchModelsResponse)
async def sync_provider_models(provider_id: str) -> ProviderFetchModelsResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Provider not found")

    try:
        models = await fetch_provider_models(dict(row))
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Failed to fetch models: {exc}") from exc

    return ProviderFetchModelsResponse(models=models)
