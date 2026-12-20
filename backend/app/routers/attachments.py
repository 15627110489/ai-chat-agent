"""File attachment upload, parsing, listing, serving, and deletion routes."""

from __future__ import annotations

import mimetypes
import re
import uuid
from pathlib import Path

from fastapi import APIRouter, File, Form, HTTPException, Query, Response, UploadFile, status
from fastapi.responses import FileResponse

from app.db import get_db, get_uploads_dir, utc_now_iso
from app.schemas import AttachmentResponse
from app.services import file_parser

router = APIRouter(prefix="/api/attachments", tags=["attachments"])
MAX_UPLOAD_BYTES = 25 * 1024 * 1024  # 25 MB safety limit


@router.post("", response_model=AttachmentResponse, status_code=status.HTTP_201_CREATED)
async def upload_attachment(
    file: UploadFile = File(...),
    session_id: str | None = Form(default=None),
    project_id: str | None = Form(default=None),
    preset_id: str | None = Form(default=None),
) -> AttachmentResponse:
    raw_bytes = await file.read(MAX_UPLOAD_BYTES + 1)
    if len(raw_bytes) > MAX_UPLOAD_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Attachment exceeds maximum allowed size ({MAX_UPLOAD_BYTES // (1024 * 1024)} MB)",
        )
    filename = Path(file.filename or "upload.bin").name or "upload.bin"
    mime_type = (
        file.content_type
        or mimetypes.guess_type(filename)[0]
        or "application/octet-stream"
    )
    att_id = str(uuid.uuid4())
    ext = re.sub(r"[^.a-z0-9]", "", Path(filename).suffix.lower())[:12]
    uploads_dir = get_uploads_dir()
    dest = uploads_dir / f"{att_id}{ext}"
    dest.write_bytes(raw_bytes)

    is_img = file_parser.is_image_file(filename, mime_type)
    extracted = file_parser.extract_text_from_bytes(filename, mime_type, raw_bytes)
    now = utc_now_iso()

    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO attachments (
                id, session_id, project_id, preset_id, filename, mime_type,
                size_bytes, storage_path, extracted_text, is_image, created_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                att_id,
                session_id,
                project_id,
                preset_id,
                filename,
                mime_type,
                len(raw_bytes),
                str(dest),
                extracted,
                1 if is_img else 0,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM attachments WHERE id = ?", (att_id,))
        row = await cursor.fetchone()

    return AttachmentResponse.from_row(dict(row))


@router.get("", response_model=list[AttachmentResponse])
async def list_attachments(
    project_id: str | None = Query(default=None),
    preset_id: str | None = Query(default=None),
    session_id: str | None = Query(default=None),
) -> list[AttachmentResponse]:
    clauses: list[str] = []
    params: list[str] = []
    if project_id:
        clauses.append("project_id = ?")
        params.append(project_id)
    if preset_id:
        clauses.append("preset_id = ?")
        params.append(preset_id)
    if session_id:
        clauses.append("session_id = ?")
        params.append(session_id)

    where = f"WHERE {' AND '.join(clauses)}" if clauses else ""
    async with get_db() as db:
        cursor = await db.execute(
            f"SELECT * FROM attachments {where} ORDER BY created_at DESC", params
        )
        rows = await cursor.fetchall()
    return [AttachmentResponse.from_row(dict(r)) for r in rows]


@router.get("/{attachment_id}/file")
async def serve_attachment_file(attachment_id: str) -> FileResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM attachments WHERE id = ?", (attachment_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Attachment not found")
    path = Path(row["storage_path"])
    if not path.exists():
        raise HTTPException(status_code=404, detail="File missing on disk")
    return FileResponse(path, media_type=row["mime_type"], filename=row["filename"])


@router.delete("/{attachment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_attachment(attachment_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("SELECT storage_path FROM attachments WHERE id = ?", (attachment_id,))
        row = await cursor.fetchone()
        if not row:
            raise HTTPException(status_code=404, detail="Attachment not found")
        path = Path(row["storage_path"])
        await db.execute("DELETE FROM attachments WHERE id = ?", (attachment_id,))
        await db.commit()
    if path.exists():
        try:
            path.unlink()
        except OSError:
            pass
    return Response(status_code=status.HTTP_204_NO_CONTENT)
