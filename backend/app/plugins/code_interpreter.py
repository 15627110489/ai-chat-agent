"""Stateful local Python Code Interpreter with session workspace, real-filename mapping, and output capture."""

from __future__ import annotations

import asyncio
import json
import mimetypes
import os
import shutil
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Any

from app.db import get_db, get_db_path, get_uploads_dir, utc_now_iso
from app.plugins import ToolAdapter

MAX_EXECUTION_SECONDS = 30
IMAGE_EXTS = {".png", ".jpg", ".jpeg", ".svg", ".webp"}
ARTIFACT_EXTS = {".csv", ".xlsx", ".xls", ".pdf", ".json", ".txt", ".html", ".md"}


def _get_session_sandbox(session_id: str | None) -> Path:
    safe_id = (session_id or "default").replace("/", "_").replace("\\", "_")
    sandbox = get_db_path().parent / "sandboxes" / safe_id
    sandbox.mkdir(parents=True, exist_ok=True)
    return sandbox


class CodeInterpreterTool(ToolAdapter):
    category = "code_interpreter"
    requires_confirmation = True

    @property
    def name(self) -> str:
        return "run_python"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Execute Python 3 code in a persistent per-session workspace directory. "
                    "User-uploaded files are available directly by their original filename in the current working directory. "
                    "Save charts or output files in the current directory or OUTPUT_DIR to display/download them."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "code": {
                            "type": "string",
                            "description": "Python 3 source code to execute",
                        },
                    },
                    "required": ["code"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        code = str(arguments.get("code", ""))
        if not code.strip():
            return json.dumps({"error": "Empty Python code"}, ensure_ascii=False)

        ctx = context or {}
        session_id = ctx.get("session_id")
        uploads_dir = get_uploads_dir()
        work_dir = _get_session_sandbox(session_id)
        out_dir = work_dir / "outputs"
        out_dir.mkdir(parents=True, exist_ok=True)

        # Mirror session attachments into work_dir under their original filenames
        mapped_files: list[str] = []
        if session_id:
            async with get_db() as db:
                cursor = await db.execute(
                    "SELECT filename, storage_path FROM attachments WHERE session_id = ?",
                    (session_id,),
                )
                for row in await cursor.fetchall():
                    src = Path(row["storage_path"])
                    if src.exists():
                        dst = work_dir / Path(row["filename"]).name
                        if not dst.exists():
                            shutil.copy2(src, dst)
                        mapped_files.append(dst.name)

        before_files = {
            p.resolve()
            for p in list(work_dir.glob("*")) + list(out_dir.glob("*"))
            if p.is_file()
        }

        script_path = work_dir / "_exec_turn.py"
        preamble = (
            "import os\n"
            f"OUTPUT_DIR = r'{out_dir}'\n"
            f"UPLOADS_DIR = r'{uploads_dir}'\n"
            "os.environ['MPLBACKEND'] = 'Agg'\n"
        )
        script_path.write_text(preamble + "\n" + code, encoding="utf-8")

        env = os.environ.copy()
        env["PYTHONIOENCODING"] = "utf-8"

        try:
            res = await asyncio.to_thread(
                subprocess.run,
                [sys.executable, str(script_path)],
                cwd=str(work_dir),
                capture_output=True,
                env=env,
                timeout=MAX_EXECUTION_SECONDS,
            )
            returncode = res.returncode
            stdout_b = res.stdout or b""
            stderr_b = res.stderr or b""
        except subprocess.TimeoutExpired:
            return json.dumps(
                {"error": f"Execution timed out after {MAX_EXECUTION_SECONDS}s"},
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)

        stdout = stdout_b.decode("utf-8", errors="replace")[:16_000]
        stderr = stderr_b.decode("utf-8", errors="replace")[:8_000]

        after_candidates = [
            p
            for p in list(out_dir.glob("*")) + list(work_dir.glob("*"))
            if p.is_file() and p.name != "_exec_turn.py"
        ]

        generated_images: list[dict[str, str]] = []
        generated_files: list[dict[str, str]] = []

        for candidate in after_candidates:
            resolved = candidate.resolve()
            if resolved in before_files and candidate.parent != out_dir:
                continue
            ext = candidate.suffix.lower()
            if ext not in IMAGE_EXTS and ext not in ARTIFACT_EXTS:
                continue

            att_id = str(uuid.uuid4())
            dest = uploads_dir / f"{att_id}{ext}"
            shutil.copy2(candidate, dest)
            is_img = ext in IMAGE_EXTS
            mime = (
                "image/svg+xml"
                if ext == ".svg"
                else (mimetypes.guess_type(candidate.name)[0] or "application/octet-stream")
            )
            async with get_db() as db:
                await db.execute(
                    """
                    INSERT INTO attachments (
                        id, session_id, project_id, preset_id, filename, mime_type,
                        size_bytes, storage_path, extracted_text, is_image, created_at
                    ) VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, '', ?, ?)
                    """,
                    (
                        att_id,
                        session_id,
                        candidate.name,
                        mime,
                        dest.stat().st_size,
                        str(dest),
                        1 if is_img else 0,
                        utc_now_iso(),
                    ),
                )
                await db.commit()
            url = f"/api/attachments/{att_id}/file"
            if is_img:
                generated_images.append({"filename": candidate.name, "url": url})
            else:
                generated_files.append({"filename": candidate.name, "url": url})

        return json.dumps(
            {
                "exit_code": returncode,
                "stdout": stdout,
                "stderr": stderr,
                "workspace_files": sorted(set(mapped_files)),
                "images": generated_images,
                "files": generated_files,
            },
            ensure_ascii=False,
        )
