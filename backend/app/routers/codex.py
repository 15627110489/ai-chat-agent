"""Codex SDK runtime status and one-click provider enablement routes."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, HTTPException

from app.db import get_db, utc_now_iso
from app.schemas import CodexStatusResponse, ProviderResponse
from app.services.codex_sdk_service import get_codex_status

router = APIRouter(prefix="/api/codex", tags=["codex"])


@router.get("/status", response_model=CodexStatusResponse)
async def codex_status() -> CodexStatusResponse:
    """Return local Codex CLI / app-server availability, auth state (redacted), and models."""
    status = await get_codex_status()
    return CodexStatusResponse(**status)


@router.post("/enable", response_model=ProviderResponse)
async def enable_codex_provider() -> ProviderResponse:
    """Idempotently create or refresh the native `Codex SDK` provider using local codex.exe."""
    status = await get_codex_status()
    if not status["available"]:
        raise HTTPException(
            status_code=503,
            detail=status.get("error") or "Local Codex CLI binary is not available",
        )

    models = status.get("models") or []
    models_json = json.dumps(models, ensure_ascii=False)
    now = utc_now_iso()

    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM providers WHERE provider_type = 'codex_sdk' ORDER BY created_at ASC LIMIT 1"
        )
        existing = await cursor.fetchone()
        if existing:
            pid = existing["id"]
            existing_models = json.loads(existing["models_json"] or "[]")
            final_models = models if models else existing_models
            await db.execute(
                """
                UPDATE providers
                SET models_json = ?, supports_tools = 1, is_enabled = 1, updated_at = ?
                WHERE id = ?
                """,
                (json.dumps(final_models, ensure_ascii=False), now, pid),
            )
            await db.commit()
            cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (pid,))
            row = await cursor.fetchone()
            return ProviderResponse.from_row(dict(row))

        pid = str(uuid.uuid4())
        await db.execute(
            """
            INSERT INTO providers (
                id, name, provider_type, base_url, api_key,
                models_json, supports_tools, is_enabled, created_at, updated_at
            ) VALUES (?, ?, 'codex_sdk', '', '', ?, 1, 1, ?, ?)
            """,
            (pid, "Codex SDK", models_json, now, now),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (pid,))
        row = await cursor.fetchone()
        return ProviderResponse.from_row(dict(row))
