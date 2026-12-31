"""Interactive WebSocket terminal rooted at the active project's bound workspace_path."""

from __future__ import annotations

import asyncio
import contextlib
import json
import subprocess
import sys
import threading
from pathlib import Path

from fastapi import APIRouter, Query, WebSocket, WebSocketDisconnect

from app.db import get_db
from app.plugins.workspace_tools import DEFAULT_WORKSPACE_ROOT

router = APIRouter(prefix="/api/terminal", tags=["terminal"])


async def _resolve_cwd(project_id: str | None) -> Path:
    if project_id:
        async with get_db() as db:
            cursor = await db.execute("SELECT workspace_path FROM projects WHERE id = ?", (project_id,))
            row = await cursor.fetchone()
        if row and row["workspace_path"]:
            p = Path(row["workspace_path"].strip()).resolve()
            if p.exists() and p.is_dir():
                return p
    return DEFAULT_WORKSPACE_ROOT


@router.websocket("/ws")
async def terminal_ws(websocket: WebSocket, project_id: str | None = Query(default=None)):
    await websocket.accept()
    cwd = await _resolve_cwd(project_id)

    if sys.platform == "win32":
        shell_cmd = ["powershell.exe", "-NoLogo", "-NoProfile", "-NoExit"]
    else:
        shell_cmd = ["/bin/bash", "-i"]

    proc = subprocess.Popen(
        shell_cmd,
        cwd=str(cwd),
        stdin=subprocess.PIPE,
        stdout=subprocess.PIPE,
        stderr=subprocess.STDOUT,
        bufsize=0,
    )

    loop = asyncio.get_running_loop()
    out_queue: asyncio.Queue[str | None] = asyncio.Queue()

    def _read_thread():
        assert proc.stdout is not None
        try:
            while True:
                chunk = proc.stdout.read(1024)
                if not chunk:
                    break
                text = chunk.decode("utf-8", errors="replace")
                loop.call_soon_threadsafe(out_queue.put_nowait, text)
        except Exception:
            pass
        finally:
            loop.call_soon_threadsafe(out_queue.put_nowait, None)

    threading.Thread(target=_read_thread, daemon=True).start()

    await websocket.send_text(
        json.dumps({"type": "ready", "cwd": str(cwd)}, ensure_ascii=False)
    )

    async def pump_stdout():
        try:
            while True:
                text = await out_queue.get()
                if text is None:
                    break
                await websocket.send_text(json.dumps({"type": "output", "data": text}, ensure_ascii=False))
        except Exception:
            pass

    reader_task = asyncio.create_task(pump_stdout())
    try:
        while True:
            raw = await websocket.receive_text()
            try:
                msg = json.loads(raw)
            except json.JSONDecodeError:
                msg = {"type": "input", "data": raw}
            if msg.get("type") == "close":
                break
            data = str(msg.get("data") or "")
            if proc.stdin and data:
                if not data.endswith("\n"):
                    data += "\n"
                await asyncio.to_thread(proc.stdin.write, data.encode("utf-8"))
                await asyncio.to_thread(proc.stdin.flush)
    except WebSocketDisconnect:
        pass
    finally:
        reader_task.cancel()
        with contextlib.suppress(asyncio.CancelledError, Exception):
            await reader_task
        with contextlib.suppress(Exception):
            if proc.poll() is None:
                proc.kill()
            await asyncio.to_thread(proc.wait, timeout=3)
