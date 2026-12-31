"""Session CRUD, pinning/archiving, export, SSE streaming chat, and HITL tool confirmation routes."""

from __future__ import annotations

import json
import uuid

from fastapi import APIRouter, HTTPException, Query, Response, status
from fastapi.responses import PlainTextResponse, StreamingResponse

from app.db import get_db, utc_now_iso
from app.schemas import (
    ChatRequest,
    MessageResponse,
    SessionCreate,
    SessionDetail,
    SessionSummary,
    SessionUpdate,
    ToolConfirmRequest,
)
from app.services.chat_service import (
    prepare_chat_turn,
    resolve_tool_confirmation,
    stream_chat_turn,
)

router = APIRouter(prefix="/api/sessions", tags=["sessions"])


@router.get("", response_model=list[SessionSummary])
async def list_sessions(
    include_archived: bool = Query(default=False),
    project_id: str | None = Query(default=None),
) -> list[SessionSummary]:
    clauses: list[str] = []
    params: list = []
    if not include_archived:
        clauses.append("s.is_archived = 0")
    if project_id:
        clauses.append("s.project_id = ?")
        params.append(project_id)
    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    async with get_db() as db:
        cursor = await db.execute(
            f"""
            SELECT s.*, (SELECT COUNT(*) FROM messages m WHERE m.session_id = s.id) AS message_count
            FROM sessions s {where}
            ORDER BY s.is_pinned DESC, s.updated_at DESC
            """,
            params,
        )
        rows = await cursor.fetchall()
    return [SessionSummary.from_row(dict(row)) for row in rows]


@router.post("", response_model=SessionDetail, status_code=status.HTTP_201_CREATED)
async def create_session(payload: SessionCreate | None = None) -> SessionDetail:
    data = payload or SessionCreate()
    session_id = str(uuid.uuid4())
    now = utc_now_iso()

    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO sessions (
                id, title, provider_id, model, system_prompt, temperature,
                project_id, is_pinned, is_archived, active_leaf_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?)
            """,
            (
                session_id,
                data.title,
                data.provider_id,
                data.model,
                data.system_prompt,
                data.temperature,
                data.project_id,
                now,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        row = await cursor.fetchone()

    summary = SessionSummary.from_row(dict(row))
    return SessionDetail(**summary.model_dump(), messages=[])


@router.get("/search")
async def search_sessions(
    q: str = Query(..., min_length=1, max_length=200),
    limit: int = Query(default=25, ge=1, le=60),
) -> list[dict]:
    """Full-text search across session titles and message contents (ChatGPT Search chats)."""
    keyword = q.strip()
    if not keyword:
        return []
    like = f"%{keyword}%"
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT m.session_id, s.title, s.updated_at, m.id AS message_id, m.role, m.content
            FROM messages m
            JOIN sessions s ON s.id = m.session_id
            WHERE s.is_archived = 0 AND (m.content LIKE ? OR s.title LIKE ?)
            ORDER BY m.created_at DESC
            LIMIT ?
            """,
            (like, like, limit * 2),
        )
        msg_rows = await cursor.fetchall()

        cursor = await db.execute(
            """
            SELECT id AS session_id, title, updated_at
            FROM sessions
            WHERE is_archived = 0 AND title LIKE ?
            ORDER BY updated_at DESC
            LIMIT ?
            """,
            (like, limit),
        )
        title_rows = await cursor.fetchall()

    results: list[dict] = []
    seen_sessions: set[str] = set()
    kw_lower = keyword.lower()

    for r in msg_rows:
        sid = r["session_id"]
        if sid in seen_sessions:
            continue
        seen_sessions.add(sid)
        content = r["content"] or ""
        idx = content.lower().find(kw_lower)
        if idx >= 0:
            start = max(0, idx - 45)
            end = min(len(content), idx + len(keyword) + 95)
            snippet = ("..." if start > 0 else "") + content[start:end].replace("\n", " ") + ("..." if end < len(content) else "")
        else:
            snippet = content[:140].replace("\n", " ")
        results.append(
            {
                "session_id": sid,
                "title": r["title"],
                "snippet": snippet,
                "role": r["role"],
                "updated_at": r["updated_at"],
            }
        )
        if len(results) >= limit:
            break

    for r in title_rows:
        sid = r["session_id"]
        if sid in seen_sessions:
            continue
        seen_sessions.add(sid)
        results.append(
            {
                "session_id": sid,
                "title": r["title"],
                "snippet": "",
                "role": "title",
                "updated_at": r["updated_at"],
            }
        )
        if len(results) >= limit:
            break

    return results


@router.get("/{session_id}", response_model=SessionDetail)
async def get_session(session_id: str) -> SessionDetail:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        session_row = await cursor.fetchone()
        if not session_row:
            raise HTTPException(status_code=404, detail="Session not found")

        cursor = await db.execute(
            "SELECT * FROM messages WHERE session_id = ? ORDER BY rowid ASC",
            (session_id,),
        )
        message_rows = await cursor.fetchall()

    summary = SessionSummary.from_row(dict(session_row))
    messages = [MessageResponse.from_row(dict(row)) for row in message_rows]
    return SessionDetail(**summary.model_dump(), messages=messages)


@router.patch("/{session_id}", response_model=SessionSummary)
async def update_session(session_id: str, payload: SessionUpdate) -> SessionSummary:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Session not found")

        current = dict(existing)
        fields = payload.model_fields_set
        title = payload.title if "title" in fields and payload.title is not None else current["title"]
        provider_id = payload.provider_id if "provider_id" in fields else current["provider_id"]
        model = payload.model if "model" in fields else current["model"]
        system_prompt = (
            payload.system_prompt
            if "system_prompt" in fields and payload.system_prompt is not None
            else current["system_prompt"]
        )
        temperature = (
            payload.temperature
            if "temperature" in fields and payload.temperature is not None
            else current["temperature"]
        )
        project_id = payload.project_id if "project_id" in fields else current.get("project_id")
        is_pinned = (
            (1 if payload.is_pinned else 0)
            if "is_pinned" in fields and payload.is_pinned is not None
            else current.get("is_pinned", 0)
        )
        is_archived = (
            (1 if payload.is_archived else 0)
            if "is_archived" in fields and payload.is_archived is not None
            else current.get("is_archived", 0)
        )
        active_leaf_id = (
            payload.active_leaf_id
            if "active_leaf_id" in fields
            else current.get("active_leaf_id")
        )
        now = utc_now_iso()

        await db.execute(
            """
            UPDATE sessions
            SET title = ?, provider_id = ?, model = ?, system_prompt = ?,
                temperature = ?, project_id = ?, is_pinned = ?, is_archived = ?,
                active_leaf_id = ?, updated_at = ?
            WHERE id = ?
            """,
            (
                title,
                provider_id,
                model,
                system_prompt,
                temperature,
                project_id,
                is_pinned,
                is_archived,
                active_leaf_id,
                now,
                session_id,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        updated = await cursor.fetchone()

    return SessionSummary.from_row(dict(updated))


@router.delete("", status_code=status.HTTP_204_NO_CONTENT)
async def delete_all_sessions() -> Response:
    """Delete all chat sessions (ChatGPT Settings -> Delete all chats)."""
    async with get_db() as db:
        await db.execute("DELETE FROM sessions")
        await db.commit()
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.post("/archive-all")
async def archive_all_sessions() -> dict[str, int]:
    """Archive all active sessions (ChatGPT Settings -> Archive all chats)."""
    now = utc_now_iso()
    async with get_db() as db:
        cursor = await db.execute(
            "UPDATE sessions SET is_archived = 1, is_pinned = 0, updated_at = ? WHERE is_archived = 0",
            (now,),
        )
        await db.commit()
        count = cursor.rowcount
    return {"archived": count}


@router.delete("/{session_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_session(session_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM sessions WHERE id = ?", (session_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Session not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{session_id}/export")
async def export_session(
    session_id: str,
    format: str = Query(default="markdown", pattern="^(markdown|json)$"),
):
    detail = await get_session(session_id)
    if format == "json":
        return Response(
            content=json.dumps(detail.model_dump(), ensure_ascii=False, indent=2),
            media_type="application/json",
            headers={"Content-Disposition": f'attachment; filename="{session_id}.json"'},
        )

    lines = [f"# {detail.title}", ""]
    if detail.system_prompt:
        lines.extend(["> **System Prompt**: " + detail.system_prompt, ""])
    for m in detail.messages:
        header = "## User" if m.role == "user" else f"## Assistant ({m.model or 'AI'})"
        lines.append(header)
        if m.reasoning_content:
            lines.extend(["", "<details><summary>思考过程</summary>", "", m.reasoning_content, "", "</details>"])
        lines.extend(["", m.content, ""])
    return PlainTextResponse(
        content="\n".join(lines),
        media_type="text/markdown; charset=utf-8",
        headers={"Content-Disposition": f'attachment; filename="{session_id}.md"'},
    )


@router.put("/{session_id}/goals", response_model=SessionSummary)
async def update_session_goals(session_id: str, payload: dict) -> SessionSummary:
    """Update the session's multi-step Goals / Tasks checklist."""
    raw_goals = payload.get("goals") if isinstance(payload, dict) else []
    normalized = [
        {
            "id": str(g.get("id") or uuid.uuid4().hex[:8]),
            "title": str(g.get("title") or "").strip(),
            "status": g.get("status") if g.get("status") in ("pending", "in_progress", "done") else "pending",
        }
        for g in (raw_goals or [])
        if isinstance(g, dict) and str(g.get("title") or "").strip()
    ]
    async with get_db() as db:
        cursor = await db.execute("SELECT id FROM sessions WHERE id = ?", (session_id,))
        if not await cursor.fetchone():
            raise HTTPException(status_code=404, detail="Session not found")
        await db.execute(
            "UPDATE sessions SET goals_json = ?, updated_at = ? WHERE id = ?",
            (json.dumps(normalized, ensure_ascii=False), utc_now_iso(), session_id),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        row = await cursor.fetchone()
    return SessionSummary.from_row(dict(row))


@router.post("/{session_id}/compact")
async def compact_session_context(session_id: str) -> dict:
    """Compact conversation history into a concise persistent summary to preserve context window."""
    from app.services import llm_router
    from app.services.chat_service import _build_active_path

    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        s_row = await cursor.fetchone()
        if not s_row:
            raise HTTPException(status_code=404, detail="Session not found")
        session = dict(s_row)

        cursor = await db.execute(
            "SELECT * FROM messages WHERE session_id = ? ORDER BY rowid ASC",
            (session_id,),
        )
        all_msgs = [dict(r) for r in await cursor.fetchall()]

        active_path = _build_active_path(all_msgs, session.get("active_leaf_id"))
        if not active_path:
            return {"compacted": False, "summary": "", "message_count": 0}

        transcript_lines = []
        for m in active_path[-30:]:
            snippet = (m.get("content") or "").strip().replace("\n", " ")[:400]
            if snippet:
                transcript_lines.append(f"{m['role'].upper()}: {snippet}")
        transcript = "\n".join(transcript_lines)

        summary = ""
        provider_id = session.get("provider_id")
        model = (session.get("model") or "").strip()
        if provider_id and model:
            cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
            p_row = await cursor.fetchone()
            if p_row and p_row["is_enabled"]:
                prov_dict = dict(p_row)
                if prov_dict.get("provider_type") == "codex_sdk" and session.get("codex_thread_id"):
                    try:
                        from app.services.codex_sdk_service import compact_codex_thread

                        ok = await compact_codex_thread(session["codex_thread_id"], prov_dict)
                        if ok:
                            summary = f"已通过 Codex SDK 原生压缩线程（thread_id={session['codex_thread_id']}）。"
                    except Exception:
                        summary = ""
                else:
                    try:
                        parts: list[str] = []
                        async for ev in llm_router.stream_chat(
                            provider=prov_dict,
                            model=model,
                            messages=[
                                {
                                    "role": "system",
                                    "content": "请将以下对话压缩为精炼的中文上下文摘要（不超过 350 字），保留关键决策、文件路径、结论和待办事项。",
                                },
                                {"role": "user", "content": transcript},
                            ],
                            temperature=0.2,
                        ):
                            if ev["type"] == "delta":
                                parts.append(ev["content"])
                        summary = "".join(parts).strip()
                    except Exception:
                        summary = ""

        if not summary:
            # Deterministic extractive fallback when offline or no LLM configured
            summary = "已压缩的历史要点：\n" + "\n".join(f"- {line[:140]}" for line in transcript_lines[-8:])

        await db.execute(
            "UPDATE sessions SET compacted_summary = ?, updated_at = ? WHERE id = ?",
            (summary, utc_now_iso(), session_id),
        )
        await db.commit()

    return {"compacted": True, "summary": summary, "message_count": len(active_path)}


@router.post("/{session_id}/fork", response_model=SessionDetail, status_code=status.HTTP_201_CREATED)
async def fork_session(
    session_id: str,
    up_to_message_id: str | None = Query(default=None),
) -> SessionDetail:
    """Fork an existing session into a new independent thread (Codex thread fork)."""
    from app.services.chat_service import _build_active_path

    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        src_row = await cursor.fetchone()
        if not src_row:
            raise HTTPException(status_code=404, detail="Session not found")
        src = dict(src_row)

        cursor = await db.execute(
            "SELECT * FROM messages WHERE session_id = ? ORDER BY rowid ASC",
            (session_id,),
        )
        all_msgs = [dict(r) for r in await cursor.fetchall()]

        leaf = up_to_message_id or src.get("active_leaf_id")
        active_path = _build_active_path(all_msgs, leaf)

        new_session_id = str(uuid.uuid4())
        now = utc_now_iso()
        new_title = f"{src['title']} (Fork)"[:200]
        forked_codex_thread_id: str | None = None
        if src.get("codex_thread_id") and src.get("provider_id"):
            cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (src["provider_id"],))
            p_row = await cursor.fetchone()
            if p_row and p_row["provider_type"] == "codex_sdk":
                ws_path: str | None = None
                if src.get("project_id"):
                    cursor = await db.execute(
                        "SELECT workspace_path FROM projects WHERE id = ?", (src["project_id"],)
                    )
                    proj_row = await cursor.fetchone()
                    if proj_row and proj_row["workspace_path"]:
                        ws_path = proj_row["workspace_path"].strip()
                try:
                    from app.services.codex_sdk_service import fork_codex_thread

                    forked_codex_thread_id = await fork_codex_thread(
                        src["codex_thread_id"], cwd=ws_path, provider=dict(p_row)
                    )
                except Exception:
                    forked_codex_thread_id = None

        await db.execute(
            """
            INSERT INTO sessions (
                id, title, provider_id, model, system_prompt, temperature,
                project_id, is_pinned, is_archived, active_leaf_id, codex_thread_id, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, 0, 0, NULL, ?, ?, ?)
            """,
            (
                new_session_id,
                new_title,
                src.get("provider_id"),
                src.get("model"),
                src.get("system_prompt") or "",
                float(src.get("temperature") or 0.7),
                src.get("project_id"),
                forked_codex_thread_id,
                now,
                now,
            ),
        )

        prev_new_id: str | None = None
        for m in active_path:
            new_msg_id = str(uuid.uuid4())
            await db.execute(
                """
                INSERT INTO messages (
                    id, session_id, parent_id, role, content, reasoning_content,
                    provider_id, model, attachments_json, tool_calls_json, usage_json, created_at
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
                """,
                (
                    new_msg_id,
                    new_session_id,
                    prev_new_id,
                    m["role"],
                    m["content"],
                    m.get("reasoning_content"),
                    m.get("provider_id"),
                    m.get("model"),
                    m.get("attachments_json") or "[]",
                    m.get("tool_calls_json") or "[]",
                    m.get("usage_json") or "{}",
                    m.get("created_at") or now,
                ),
            )
            prev_new_id = new_msg_id

        if prev_new_id:
            await db.execute(
                "UPDATE sessions SET active_leaf_id = ? WHERE id = ?",
                (prev_new_id, new_session_id),
            )
        await db.commit()

    return await get_session(new_session_id)


@router.post("/{session_id}/chat")
async def chat_stream(session_id: str, payload: ChatRequest) -> StreamingResponse:
    turn = await prepare_chat_turn(session_id, payload)
    return StreamingResponse(
        stream_chat_turn(turn),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )


@router.post("/{session_id}/tools/{call_id}/confirm")
async def confirm_tool_call(
    session_id: str,
    call_id: str,
    payload: ToolConfirmRequest,
) -> dict[str, bool]:
    ok = resolve_tool_confirmation(call_id, payload.approved)
    if not ok:
        raise HTTPException(status_code=404, detail="Pending tool confirmation not found or expired")
    return {"resolved": True, "approved": payload.approved}
