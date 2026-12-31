"""Projects routes: workspace CRUD, AGENTS.md/Skills context inspection, Git diff panel, and external Open-In."""

from __future__ import annotations

import os
import shutil
import subprocess
import sys
import uuid
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, HTTPException, Query, Response, WebSocket, WebSocketDisconnect, status
from pydantic import BaseModel

from app.db import get_db, utc_now_iso
from app.plugins.git_tools import get_file_git_diff, get_workspace_git_summary, run_git_action
from app.plugins.workspace_tools import IGNORED_DIRS
from app.schemas import ProjectCreate, ProjectResponse, ProjectUpdate
from app.services.workspace_context import discover_instruction_files, discover_skills

router = APIRouter(prefix="/api/projects", tags=["projects"])


class OpenInRequest(BaseModel):
    target: Literal["vscode", "explorer", "terminal"] = "vscode"


class SaveFileRequest(BaseModel):
    path: str
    content: str


class CreateSkillRequest(BaseModel):
    name: str
    description: str = ""
    instructions: str = ""


class GitActionRequest(BaseModel):
    action: Literal["stage", "unstage", "revert", "commit"]
    path: str | None = None
    message: str | None = None


@router.get("", response_model=list[ProjectResponse])
async def list_projects() -> list[ProjectResponse]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM projects ORDER BY updated_at DESC")
        rows = await cursor.fetchall()
    return [ProjectResponse(**dict(r)) for r in rows]


@router.post("", response_model=ProjectResponse, status_code=status.HTTP_201_CREATED)
async def create_project(payload: ProjectCreate) -> ProjectResponse:
    project_id = str(uuid.uuid4())
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO projects (id, name, description, system_prompt, workspace_path, color, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?)
            """,
            (
                project_id,
                payload.name,
                payload.description.strip(),
                payload.system_prompt.strip(),
                payload.workspace_path.strip(),
                (payload.color or "default").strip(),
                now,
                now,
            ),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM projects WHERE id = ?", (project_id,))
        row = await cursor.fetchone()
    return ProjectResponse(**dict(row))


@router.put("/{project_id}", response_model=ProjectResponse)
async def update_project(project_id: str, payload: ProjectUpdate) -> ProjectResponse:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM projects WHERE id = ?", (project_id,))
        existing = await cursor.fetchone()
        if not existing:
            raise HTTPException(status_code=404, detail="Project not found")
        cur = dict(existing)
        name = payload.name.strip() if payload.name is not None else cur["name"]
        desc = payload.description.strip() if payload.description is not None else cur["description"]
        prompt = (
            payload.system_prompt.strip()
            if payload.system_prompt is not None
            else cur["system_prompt"]
        )
        ws_path = (
            payload.workspace_path.strip()
            if payload.workspace_path is not None
            else cur.get("workspace_path", "")
        )
        color = (
            payload.color.strip()
            if payload.color is not None
            else cur.get("color", "default")
        )
        now = utc_now_iso()
        await db.execute(
            """
            UPDATE projects
            SET name = ?, description = ?, system_prompt = ?, workspace_path = ?, color = ?, updated_at = ?
            WHERE id = ?
            """,
            (name, desc, prompt, ws_path, color, now, project_id),
        )
        await db.commit()
        cursor = await db.execute("SELECT * FROM projects WHERE id = ?", (project_id,))
        row = await cursor.fetchone()
    return ProjectResponse(**dict(row))


@router.delete("/{project_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_project(project_id: str) -> Response:
    async with get_db() as db:
        cursor = await db.execute("DELETE FROM projects WHERE id = ?", (project_id,))
        await db.commit()
        if cursor.rowcount == 0:
            raise HTTPException(status_code=404, detail="Project not found")
    return Response(status_code=status.HTTP_204_NO_CONTENT)


async def _get_project_workspace(project_id: str) -> tuple[dict[str, Any], str]:
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM projects WHERE id = ?", (project_id,))
        row = await cursor.fetchone()
    if not row:
        raise HTTPException(status_code=404, detail="Project not found")
    proj = dict(row)
    return proj, (proj.get("workspace_path") or "").strip()


@router.get("/{project_id}/context")
async def get_project_context(project_id: str) -> dict[str, Any]:
    """Inspect discovered AGENTS.md/CLAUDE.md instruction files and SKILL.md skills for a project."""
    _, ws_path = await _get_project_workspace(project_id)
    exists = bool(ws_path and Path(ws_path).is_dir())
    instructions = discover_instruction_files(ws_path) if exists else []
    skills = discover_skills(ws_path) if exists else []
    return {
        "project_id": project_id,
        "workspace_path": ws_path,
        "workspace_exists": exists,
        "instructions": [
            {
                "name": i["name"],
                "relative_path": i["relative_path"],
                "bytes": i["bytes"],
                "truncated": i["truncated"],
            }
            for i in instructions
        ],
        "skills": [
            {
                "name": s["name"],
                "description": s["description"],
                "relative_path": s["relative_path"],
            }
            for s in skills
        ],
    }


@router.get("/{project_id}/git")
async def get_project_git(project_id: str) -> dict[str, Any]:
    """Return live Git branch, changed files, recent commits, and unified diff for a project."""
    _, ws_path = await _get_project_workspace(project_id)
    return await get_workspace_git_summary(ws_path)


@router.get("/{project_id}/file")
async def read_project_file(project_id: str, path: str = Query(..., min_length=1)) -> dict[str, Any]:
    """Read a workspace file safely for inline Codex file-chip Canvas preview."""
    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project workspace_path is not configured")
    root = Path(ws_path).resolve()
    target = (root / path).resolve()
    try:
        target.relative_to(root)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Path escapes workspace root") from exc
    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    content = target.read_text(encoding="utf-8", errors="replace")
    ext = target.suffix.lstrip(".").lower()
    lang_map = {
        "py": "python",
        "ts": "typescript",
        "tsx": "tsx",
        "js": "javascript",
        "jsx": "jsx",
        "md": "markdown",
        "json": "json",
        "html": "html",
        "css": "css",
        "yml": "yaml",
        "yaml": "yaml",
        "sh": "bash",
        "ps1": "powershell",
    }
    return {
        "path": str(target.relative_to(root)).replace("\\", "/"),
        "name": target.name,
        "language": lang_map.get(ext, ext or "text"),
        "content": content[:80000],
    }


@router.put("/{project_id}/file")
async def save_project_file(project_id: str, payload: SaveFileRequest) -> dict[str, Any]:
    """Save edited file content safely back to the project's bound workspace."""
    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project workspace_path is not configured")
    root = Path(ws_path).resolve()
    if "\x00" in payload.path:
        raise HTTPException(status_code=400, detail="Invalid path")
    target = (root / payload.path).resolve()
    try:
        rel = target.relative_to(root)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Path escapes workspace root") from exc
    if ".git" in rel.parts:
        raise HTTPException(status_code=403, detail="Refusing to modify .git internal files")
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(payload.content, encoding="utf-8")
    return {
        "ok": True,
        "path": str(target.relative_to(root)).replace("\\", "/"),
        "bytes": len(payload.content.encode("utf-8")),
    }


@router.get("/{project_id}/raw")
async def get_project_file_raw(project_id: str, path: str = Query(..., min_length=1)):
    """Stream raw workspace file (video/image/audio/pdf) safely with MIME detection."""
    import mimetypes
    from fastapi.responses import FileResponse

    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project workspace_path is not configured")
    root = Path(ws_path).resolve()
    if "\x00" in path:
        raise HTTPException(status_code=400, detail="Invalid path")
    target = (root / path).resolve()
    try:
        rel = target.relative_to(root)
    except ValueError as exc:
        raise HTTPException(status_code=403, detail="Path escapes workspace root") from exc
    if ".git" in rel.parts:
        raise HTTPException(status_code=403, detail="Refusing to access .git internal files")
    if not target.is_file():
        raise HTTPException(status_code=404, detail="File not found")
    mime, _ = mimetypes.guess_type(str(target))
    return FileResponse(target, media_type=mime or "application/octet-stream")


@router.get("/{project_id}/tree")
async def get_project_file_tree(
    project_id: str,
    max_depth: int = Query(default=3, ge=1, le=5),
) -> dict[str, Any]:
    """Return nested workspace directory tree for Codex File Explorer."""
    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        return {"workspace_path": ws_path, "tree": []}
    root = Path(ws_path).resolve()

    def _walk(curr: Path, depth: int) -> list[dict[str, Any]]:
        if depth > max_depth:
            return []
        nodes: list[dict[str, Any]] = []
        try:
            items = sorted(curr.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower()))
        except OSError:
            return []
        for item in items:
            if item.name in IGNORED_DIRS:
                continue
            rel = str(item.relative_to(root)).replace("\\", "/")
            if item.is_dir():
                nodes.append(
                    {
                        "name": item.name,
                        "path": rel,
                        "type": "dir",
                        "children": _walk(item, depth + 1),
                    }
                )
            else:
                nodes.append({"name": item.name, "path": rel, "type": "file"})
            if len(nodes) >= 80:
                break
        return nodes

    return {"workspace_path": str(root), "tree": _walk(root, 1)}


@router.get("/{project_id}/git/diff")
async def get_project_file_diff(
    project_id: str, path: str = Query(..., min_length=1),
    scope: str | None = Query(None, pattern="^(staged|unstaged|all)$"),
) -> dict[str, Any]:
    """Return unified diff for a specific file in the bound workspace."""
    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project workspace_path is not configured")
    return await get_file_git_diff(ws_path, path, scope)


@router.post("/{project_id}/git/action")
async def project_git_action(project_id: str, payload: GitActionRequest) -> dict[str, Any]:
    """Run stage / unstage / revert / commit on the project's bound Git repository."""
    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project workspace_path is not configured")
    res = await run_git_action(ws_path, payload.action, payload.path, payload.message)
    if not res.get("ok"):
        raise HTTPException(status_code=400, detail=res.get("error") or "Git action failed")
    return res


@router.post("/{project_id}/skills", status_code=status.HTTP_201_CREATED)
async def create_project_skill(project_id: str, payload: CreateSkillRequest) -> dict[str, Any]:
    """Create a new progressive skill under .agents/skills/<slug>/SKILL.md."""
    import re

    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project workspace_path is not configured")
    slug = re.sub(r"[^a-zA-Z0-9_-]+", "-", payload.name.strip()).strip("-").lower()
    if not slug:
        raise HTTPException(status_code=400, detail="Invalid skill name")
    root = Path(ws_path).resolve()
    skill_path = root / ".agents" / "skills" / slug / "SKILL.md"
    skill_path.parent.mkdir(parents=True, exist_ok=True)
    desc = payload.description.strip() or f"Custom workspace skill: {payload.name.strip()}"
    body = payload.instructions.strip() or f"# {payload.name.strip()}\n\n在此编写技能执行步骤与约束。"
    content = f"---\nname: {slug}\ndescription: {desc}\n---\n\n{body}\n"
    skill_path.write_text(content, encoding="utf-8")
    return {
        "name": slug,
        "description": desc,
        "relative_path": str(skill_path.relative_to(root)).replace("\\", "/"),
        "content": content,
    }


@router.post("/{project_id}/auto-review")
async def auto_review_project_diff(project_id: str) -> dict[str, Any]:
    """Run an automated AI Code Review on the project's current Git Diff (Codex auto_review)."""
    import json
    from app.services import llm_router

    _, ws_path = await _get_project_workspace(project_id)
    summary = await get_workspace_git_summary(ws_path)
    if not summary.get("is_git_repo"):
        raise HTTPException(status_code=400, detail=summary.get("error") or "Not a Git repository")

    all_scope = (summary.get("scopes") or {}).get("all") or {}
    diff_text = ((all_scope.get("diff") or summary.get("diff")) or "").strip()
    files = all_scope.get("files") or summary.get("files") or []
    branch = summary.get("branch") or ""
    if not diff_text and not files:
        return {
            "ok": True,
            "status": "clean",
            "branch": branch,
            "model": "",
            "provider_name": "",
            "total_files": 0,
            "reviewed_files": 0,
            "truncated": False,
            "error": None,
            "report_markdown": f"# Auto-Review ({branch})\n\n工作区干净，暂无未提交改动需要审查。",
        }

    review_limit = 24_000
    truncated = bool(all_scope.get("truncated")) or len(diff_text) > review_limit
    review_instructions = ""

    async with get_db() as db:
        cursor = await db.execute(
            "SELECT * FROM providers WHERE is_enabled = 1 "
            "ORDER BY CASE WHEN provider_type = 'codex_sdk' THEN 0 ELSE 1 END, updated_at DESC LIMIT 1"
        )
        p_row = await cursor.fetchone()
        s_cursor = await db.execute(
            "SELECT value_json FROM settings WHERE key = 'code_review_instructions'"
        )
        s_row = await s_cursor.fetchone()
        if s_row and s_row["value_json"]:
            try:
                val = json.loads(s_row["value_json"])
                if isinstance(val, str):
                    review_instructions = val.strip()
            except Exception:
                pass

    if not p_row:
        err_msg = "未配置已启用的模型提供商，无法执行 AI 代码审查。"
        return {
            "ok": False,
            "status": "failed",
            "branch": branch,
            "model": "",
            "provider_name": "",
            "total_files": len(files),
            "reviewed_files": 0,
            "truncated": truncated,
            "error": err_msg,
            "report_markdown": f"# Auto-Review 失败\n\n原因：{err_msg}",
        }

    provider = dict(p_row)
    models = json.loads(provider.get("models_json") or "[]")
    if not models:
        err_msg = f"提供商「{provider['name']}」尚未配置可用模型。"
        return {
            "ok": False,
            "status": "failed",
            "branch": branch,
            "model": "",
            "provider_name": provider["name"],
            "total_files": len(files),
            "reviewed_files": 0,
            "truncated": truncated,
            "error": err_msg,
            "report_markdown": f"# Auto-Review 失败\n\n原因：{err_msg}",
        }

    used_model = models[0]
    file_list = "\n".join(f"- [{f['status']}] {f['path']}" for f in files[:60])
    prompt = (
        f"分支：{branch}\n变更文件（共 {len(files)} 个）：\n{file_list}\n\n"
        f"{'注：Diff 已截断至前 24000 字符。\n' if truncated else ''}"
        f"Unified Diff：\n```diff\n{diff_text[:review_limit]}\n```"
    )
    sys_prompt = (
        "你是资深代码审查工程师（Codex Auto-Review）。请审查这份 Git Diff，"
        "按 Markdown 格式输出：1) 总体评价 2) 潜在 Bug / 安全隐患（标注文件路径与行号）"
        " 3) 改进建议。若无明显问题请明确说明。"
    )
    if review_instructions:
        sys_prompt += f"\n\n附加审查规则：\n{review_instructions}"

    review_md = ""
    err_msg = ""
    try:
        if provider.get("provider_type") == "codex_sdk":
            from app.services import codex_sdk_service

            async def _noop_persist(**_kwargs):
                return None

            def _json_frame(payload: dict[str, Any]) -> str:
                return json.dumps(payload, ensure_ascii=False)

            parts: list[str] = []
            async for raw_evt in codex_sdk_service.stream_codex_turn(
                turn={
                    "session_id": f"auto-review-{project_id}",
                    "provider": provider,
                    "provider_id": provider["id"],
                    "model": used_model,
                    "is_temporary": True,
                    "workspace_path": ws_path,
                    "approval_mode": "read_only",
                    "raw_user_content": prompt,
                    "raw_attachments": [],
                    "codex_developer_instructions": sys_prompt,
                },
                pending_confirmations={},
                sse_frame_fn=_json_frame,
                persist_assistant_fn=_noop_persist,
            ):
                evt = json.loads(raw_evt)
                if evt.get("type") == "delta":
                    parts.append(str(evt.get("content") or ""))
                elif evt.get("type") == "error":
                    err_msg = str(evt.get("message") or "Codex review error")
            review_md = "".join(parts).strip()
        else:
            parts = []
            async for ev in llm_router.stream_chat(
                provider=provider,
                model=used_model,
                messages=[
                    {"role": "system", "content": sys_prompt},
                    {"role": "user", "content": prompt},
                ],
                temperature=0.2,
            ):
                if ev["type"] == "delta":
                    parts.append(ev["content"])
            review_md = "".join(parts).strip()
    except Exception as exc:
        err_msg = str(exc)

    if err_msg or not review_md:
        final_err = err_msg or "模型未返回审查内容。"
        return {
            "ok": False,
            "status": "failed",
            "branch": branch,
            "model": used_model,
            "provider_name": provider["name"],
            "total_files": len(files),
            "reviewed_files": 0,
            "truncated": truncated,
            "error": final_err,
            "report_markdown": f"# Auto-Review 失败\n\n原因：{final_err}",
        }

    return {
        "ok": True,
        "status": "completed",
        "branch": branch,
        "model": used_model,
        "provider_name": provider["name"],
        "total_files": len(files),
        "reviewed_files": len(files),
        "truncated": truncated,
        "error": None,
        "report_markdown": review_md,
    }


@router.websocket("/{project_id}/watch")
async def watch_project_workspace(websocket: WebSocket, project_id: str):
    """Stream real-time filesystem change notifications for the project's bound workspace."""
    import asyncio
    import json

    await websocket.accept()
    try:
        _, ws_path = await _get_project_workspace(project_id)
    except HTTPException:
        await websocket.close()
        return

    if not ws_path or not Path(ws_path).is_dir():
        await websocket.close()
        return

    try:
        from watchfiles import awatch
    except ImportError:
        await websocket.close()
        return

    stop_event = asyncio.Event()

    async def watch_loop():
        async for changes in awatch(ws_path, stop_event=stop_event, debounce=800):
            filtered = []
            for _chg, fpath in changes:
                parts = Path(fpath).parts
                if any(p in IGNORED_DIRS for p in parts):
                    continue
                filtered.append(str(fpath))
            if filtered:
                await websocket.send_text(
                    json.dumps({"type": "fs_changed", "count": len(filtered)}, ensure_ascii=False)
                )

    watcher_task = asyncio.create_task(watch_loop())
    try:
        while True:
            await websocket.receive_text()
    except WebSocketDisconnect:
        pass
    finally:
        stop_event.set()
        watcher_task.cancel()


@router.post("/{project_id}/open-in")
async def open_project_in(project_id: str, payload: OpenInRequest) -> dict[str, Any]:
    """Launch VS Code, File Explorer, or Terminal at the project's bound local directory."""
    _, ws_path = await _get_project_workspace(project_id)
    if not ws_path or not Path(ws_path).is_dir():
        raise HTTPException(status_code=400, detail="Project does not have a valid bound workspace_path")

    target_dir = str(Path(ws_path).resolve())
    try:
        if payload.target == "explorer":
            if sys.platform == "win32":
                os.startfile(target_dir)  # type: ignore[attr-defined]
            elif sys.platform == "darwin":
                subprocess.Popen(["open", target_dir])
            else:
                subprocess.Popen(["xdg-open", target_dir])
        elif payload.target == "vscode":
            code_bin = shutil.which("code") or shutil.which("code.cmd")
            if not code_bin:
                raise HTTPException(status_code=400, detail="VS Code CLI ('code') not found in PATH")
            subprocess.Popen([code_bin, target_dir])
        elif payload.target == "terminal":
            if sys.platform == "win32":
                wt_bin = shutil.which("wt")
                if wt_bin:
                    subprocess.Popen([wt_bin, "-d", target_dir])
                else:
                    subprocess.Popen(["powershell.exe", "-NoExit", "-Command", f"Set-Location '{target_dir}'"])
            elif sys.platform == "darwin":
                subprocess.Popen(["open", "-a", "Terminal", target_dir])
            else:
                subprocess.Popen(["x-terminal-emulator"], cwd=target_dir)
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(status_code=500, detail=f"Failed to open {payload.target}: {exc}") from exc

    return {"opened": True, "target": payload.target, "path": target_dir}
