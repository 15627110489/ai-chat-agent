"""Hooks configuration routes (PreToolUse / PostToolUse / Stop)."""

from __future__ import annotations

import uuid
from typing import Literal

from fastapi import APIRouter
from pydantic import BaseModel, Field

from app.services import hooks_service

router = APIRouter(prefix="/api/hooks", tags=["hooks"])


class HookItem(BaseModel):
    id: str = Field(default_factory=lambda: str(uuid.uuid4())[:8])
    name: str = Field(default="Hook", max_length=80)
    event: Literal["PreToolUse", "PostToolUse", "Stop"] = "PostToolUse"
    matcher: str = Field(default="*", max_length=120)
    command: str = Field(..., min_length=1, max_length=1000)
    enabled: bool = True
    timeout_sec: int = Field(default=10, ge=1, le=30)


class HooksPayload(BaseModel):
    hooks: list[HookItem] = Field(default_factory=list)


@router.get("")
async def list_hooks() -> dict[str, list[dict]]:
    return {"hooks": await hooks_service.get_global_hooks()}


@router.put("")
async def update_hooks(payload: HooksPayload) -> dict[str, list[dict]]:
    saved = await hooks_service.save_global_hooks([h.model_dump() for h in payload.hooks])
    return {"hooks": saved}
