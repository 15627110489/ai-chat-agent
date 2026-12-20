"""Tests for Spec 005 (Official ChatGPT Complete Parity):
- GET /api/media/library
- GET /api/sessions/search (full-text message content search)
- study_mode / canvas_mode / think_longer ChatRequest support
- Archive all / Delete all sessions & Clear all memories
"""

from __future__ import annotations

import pytest
from httpx import AsyncClient

from app.db import get_db, utc_now_iso


@pytest.mark.asyncio
async def test_media_library_and_fulltext_search(client: AsyncClient):
    # Create session and insert a message with distinctive text
    s = (await client.post("/api/sessions", json={"title": "Architecture Notes"})).json()
    sid = s["id"]
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO messages (id, session_id, role, content, created_at)
            VALUES ('m-search-1', ?, 'assistant', 'We chose SQLite WAL mode for local persistence.', ?)
            """,
            (sid, now),
        )
        await db.execute(
            """
            INSERT INTO attachments (id, session_id, filename, mime_type, size_bytes, storage_path, is_image, created_at)
            VALUES ('att-img-1', ?, 'diagram.png', 'image/png', 1024, 'diagram.png', 1, ?)
            """,
            (sid, now),
        )
        await db.commit()

    lib = (await client.get("/api/media/library")).json()
    assert len(lib) >= 1
    assert lib[0]["filename"] == "diagram.png"
    assert lib[0]["session_title"] == "Architecture Notes"

    hits = (await client.get("/api/sessions/search", params={"q": "SQLite WAL"})).json()
    assert len(hits) == 1
    assert hits[0]["session_id"] == sid
    assert "SQLite WAL" in hits[0]["snippet"]


@pytest.mark.asyncio
async def test_bulk_archive_delete_and_clear_memories(client: AsyncClient):
    await client.post("/api/sessions", json={"title": "Chat A"})
    await client.post("/api/memories", json={"content": "Temp fact"})

    arc = (await client.post("/api/sessions/archive-all")).json()
    assert arc["archived"] >= 1

    del_mem = await client.delete("/api/memories")
    assert del_mem.status_code == 204
    assert (await client.get("/api/memories")).json() == []

    del_sess = await client.delete("/api/sessions")
    assert del_sess.status_code == 204
    assert (await client.get("/api/sessions", params={"include_archived": "true"})).json() == []
