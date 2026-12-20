"""Image generation & DOCX report export routes."""

from __future__ import annotations

import io
import re

from fastapi import APIRouter, HTTPException, Response
from pydantic import BaseModel, Field

from app.db import get_db
from app.schemas import ImageGenRequest, ImageGenResponse
from app.services.llm_router import generate_image

router = APIRouter(prefix="/api/media", tags=["media"])


class DocxExportRequest(BaseModel):
    title: str = Field(default="Research Report", max_length=200)
    markdown: str = Field(..., min_length=1)


@router.get("/library")
async def list_media_library() -> list[dict]:
    """Return all generated and uploaded image assets across sessions for ChatGPT Library gallery."""
    async with get_db() as db:
        cursor = await db.execute(
            """
            SELECT a.id, a.session_id, a.project_id, a.filename, a.mime_type,
                   a.size_bytes, a.created_at, s.title AS session_title
            FROM attachments a
            LEFT JOIN sessions s ON s.id = a.session_id
            WHERE a.is_image = 1
            ORDER BY a.created_at DESC
            LIMIT 200
            """
        )
        rows = await cursor.fetchall()
    return [
        {
            "id": r["id"],
            "session_id": r["session_id"],
            "project_id": r["project_id"],
            "session_title": r["session_title"] or "图片素材",
            "filename": r["filename"],
            "mime_type": r["mime_type"],
            "size_bytes": int(r["size_bytes"] or 0),
            "url": f"/api/attachments/{r['id']}/file",
            "created_at": r["created_at"],
        }
        for r in rows
    ]


@router.post("/images", response_model=ImageGenResponse)
async def create_image(payload: ImageGenRequest) -> ImageGenResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (payload.provider_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Provider not found")

    try:
        res = await generate_image(dict(row), payload.model, payload.prompt, payload.size)
        return ImageGenResponse(**res)
    except Exception as exc:
        raise HTTPException(status_code=502, detail=f"Image generation failed: {exc}") from exc


@router.post("/export-docx")
async def export_markdown_to_docx(payload: DocxExportRequest) -> Response:
    """Convert Markdown / Deep Research report into a formatted .docx document."""
    try:
        from docx import Document
    except ImportError as exc:
        raise HTTPException(status_code=500, detail="python-docx is not installed") from exc

    doc = Document()
    doc.add_heading(payload.title.strip() or "Report", level=0)

    for raw_line in payload.markdown.splitlines():
        line = raw_line.rstrip()
        if not line.strip():
            continue
        if line.startswith("### "):
            doc.add_heading(line[4:].strip(), level=3)
        elif line.startswith("## "):
            doc.add_heading(line[3:].strip(), level=2)
        elif line.startswith("# "):
            doc.add_heading(line[2:].strip(), level=1)
        elif re.match(r"^\s*[-*+]\s+", line):
            clean = re.sub(r"^\s*[-*+]\s+", "", line)
            doc.add_paragraph(clean, style="List Bullet")
        elif re.match(r"^\s*\d+\.\s+", line):
            clean = re.sub(r"^\s*\d+\.\s+", "", line)
            doc.add_paragraph(clean, style="List Number")
        else:
            doc.add_paragraph(line)

    buf = io.BytesIO()
    doc.save(buf)
    safe_name = re.sub(r"[^a-zA-Z0-9_-]+", "_", payload.title.strip())[:48] or "report"
    return Response(
        content=buf.getvalue(),
        media_type="application/vnd.openxmlformats-officedocument.wordprocessingml.document",
        headers={"Content-Disposition": f'attachment; filename="{safe_name}.docx"'},
    )
