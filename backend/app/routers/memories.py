"""Persistent global & project-isolated Memory CRUD routes."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException, Query, Response, status

from app.db import get_db, utc_now_iso
from app.schemas import MemoryCreate, MemoryResponse, MemoryUpdate
from app.services import memory_service

router = APIRouter(prefix="/api/memories", tags=["memories"])


@router.get("", response_model=list[MemoryResponse])
async def list_memories(
    project_id: str | None = Query(default=None),
    scope: str = Query(default="all", pattern="^(all|global|project)$"),
) -> list[MemoryResponse]:
    async with get_db() as db:
        if scope == "global":
            cursor = await db.execute(
                "SELECT * FROM memories WHERE project_id IS NULL OR project_id = '' ORDER BY updated_at DESC"
            )
        elif scope == "project" and project_id:
            cursor = await db.execute(
                "SELECT * FROM memories WHERE project_id = ? ORDER BY updated_at DESC",
                (project_id,),
            )
        elif project_id:
            cursor = await db.execute(
                "SELECT * FROM memories WHERE project_id = ? OR project_id IS NULL OR project_id = '' ORDER BY updated_at DESC",
                (project_id,),
            )
        else:
            cursor = await db.execute("SELECT * FROM memories ORDER BY updated_at DESC")
        rows = await cursor.fetchall()
    return [MemoryResponse.from_row(dict(r)) for r in rows]


@router.post("", response_model=MemoryResponse, status_code=status.HTTP_201_CREATED)
async def create_memory(payload: MemoryCreate) -> MemoryResponse:
    saved = await memory_service.add_memory(
        content=payload.content,
        category=payload.category,
        source_session_id=payload.source_session_id,
        project_id=payload.project_id,
    )
    if not payload.is_enabled:
        async with get_db() as db:
            await db.execute("UPDATE memories SET is_enabled = 0 WHERE id = ?", (saved["id"],))
            await db.commit()
        saved["is_enabled"] = False
    return MemoryResponse(**saved)


@router.put("/{memory_id}", response_model=MemoryResponse)
async def update_memory(memory_id: str, payload: MemoryUpdate) -> MemoryResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM memories WHERE id = ?", (memory_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Memory not found")
        cur = dict(existing)
        fields = payload.model_fields_set
        content = payload.content.strip() if payload.content is not None else cur["content"]
        category = payload.category.strip() if payload.category is not None else cur["category"]
        project_id = payload.project_id if "project_id" in fields else cur.get("project_id")
        is_enabled = (
            (1 if payload.is_enabled else 0)
            if payload.is_enabled is not None
            else cur["is_enabled"]
        )
        now = utc_now_iso()
        await db.execute(
            "UPDATE memories SET content = ?, category = ?, project_id = ?, is_enabled = ?, updated_at = ? WHERE id = ?",
            (content, category, project_id, is_enabled, now, memory_id),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM memories WHERE id = ?", (memory_id,))
        row = await cursor.fetchone()
    return MemoryResponse.from_row(dict(row))


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def clear_all_memories() -> Response:
    """Delete all saved memories (ChatGPT Settings -> Personalization -> Clear all memories)."""
    async with get_db() as db:
        await db.execute("DELETE FROM memories")
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.delete("/{memory_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_memory(memory_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM memories WHERE id = ?", (memory_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Memory not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)
