"""Local workspace Agent tools (list_dir, read_file, search_files, write_file, run_command)."""

from __future__ import annotations

import asyncio
import contextlib
import json
import os
import re
import signal
import subprocess
import sys
from pathlib import Path
from typing import Any

from app.plugins import ToolAdapter

DEFAULT_WORKSPACE_ROOT = Path(__file__).resolve().parent.parent.parent.parent
IGNORED_DIRS = {".git", "node_modules", ".venv", "venv", "__pycache__", "dist", ".pytest_cache"}

# Catastrophic destructive shell patterns blocked unconditionally
_DANGEROUS_CMD_PATTERNS = (
    re.compile(r"\brm\s+-[a-zA-Z]*r[a-zA-Z]*f[a-zA-Z]*\s+(/|~|\*|[a-zA-Z]:\\)", re.IGNORECASE),
    re.compile(r"\b(rd|rmdir)\s+(/s|/q|\s)+[a-zA-Z]:\\", re.IGNORECASE),
    re.compile(r"\bdel\s+(/[fqs]\s+)*[a-zA-Z]:\\", re.IGNORECASE),
    re.compile(r"\bformat\s+[a-zA-Z]:", re.IGNORECASE),
    re.compile(r"\b(shutdown|reboot|halt|poweroff)\b", re.IGNORECASE),
    re.compile(r"\bmkfs(\.\w+)?\b", re.IGNORECASE),
    re.compile(r":\(\)\s*\{\s*:\s*\|\s*:\s*&\s*\}\s*;\s*:"),
)


def _is_dangerous_command(cmd: str) -> bool:
    return any(pat.search(cmd) for pat in _DANGEROUS_CMD_PATTERNS)


def _kill_process_tree(proc: subprocess.Popen[bytes]) -> None:
    """Force-terminate a subprocess and all of its descendants across Windows and POSIX."""
    if proc.poll() is not None:
        return
    try:
        if sys.platform == "win32":
            subprocess.run(
                ["taskkill", "/F", "/T", "/PID", str(proc.pid)],
                capture_output=True,
                timeout=5,
            )
        else:
            os.killpg(os.getpgid(proc.pid), signal.SIGKILL)
    except Exception:
        with contextlib.suppress(Exception):
            proc.kill()
    with contextlib.suppress(Exception):
        proc.wait(timeout=3)


def _resolve_root(context: dict[str, Any] | None) -> Path:
    ws = (context or {}).get("workspace_path") or ""
    if ws.strip():
        p = Path(ws.strip()).resolve()
        if p.exists() and p.is_dir():
            return p
    return DEFAULT_WORKSPACE_ROOT


def _safe_resolve(root: Path, rel_path: str, *, allow_git_internals: bool = True) -> Path:
    if "\x00" in (rel_path or ""):
        raise ValueError("Invalid null byte in path")
    target = (root / (rel_path or ".")).resolve()
    try:
        rel = target.relative_to(root)
    except ValueError as exc:
        raise ValueError(f"Path '{rel_path}' escapes workspace root '{root}'") from exc
    if not allow_git_internals and (".git" in rel.parts):
        raise ValueError("Refusing to write inside .git internal directory")
    return target


class ListDirTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "list_dir"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "List files and subdirectories in the bound local workspace directory.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {
                            "type": "string",
                            "description": "Relative directory path inside workspace (default '.')",
                            "default": ".",
                        },
                    },
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        try:
            target = _safe_resolve(root, str(arguments.get("path") or "."))
            if not target.is_dir():
                return json.dumps({"error": f"Not a directory: {target}"}, ensure_ascii=False)
            entries = []
            for item in sorted(target.iterdir(), key=lambda p: (not p.is_dir(), p.name.lower())):
                if item.name in IGNORED_DIRS:
                    continue
                entries.append(
                    {
                        "name": item.name,
                        "type": "dir" if item.is_dir() else "file",
                        "size": item.stat().st_size if item.is_file() else None,
                    }
                )
                if len(entries) >= 120:
                    break
            return json.dumps(
                {"workspace": str(root), "path": str(target.relative_to(root)), "entries": entries},
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


class ReadFileTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "read_file"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Read text contents of a file inside the local workspace.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Relative path to file"},
                        "start_line": {"type": "integer", "default": 1},
                        "end_line": {"type": "integer", "default": 200},
                    },
                    "required": ["path"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        try:
            target = _safe_resolve(root, str(arguments.get("path") or ""))
            if not target.is_file():
                return json.dumps({"error": f"File not found: {arguments.get('path')}"}, ensure_ascii=False)
            lines = target.read_text(encoding="utf-8", errors="replace").splitlines()
            start = max(1, int(arguments.get("start_line") or 1))
            end = min(len(lines), int(arguments.get("end_line") or 200))
            snippet = "\n".join(f"{i}: {lines[i - 1]}" for i in range(start, end + 1))
            return json.dumps(
                {
                    "path": str(target.relative_to(root)),
                    "total_lines": len(lines),
                    "range": f"{start}-{end}",
                    "content": snippet[:18_000],
                },
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


class SearchFilesTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "search_files"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Search for a keyword across text/code files in the local workspace.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "query": {"type": "string", "description": "Case-insensitive search text"},
                        "path": {"type": "string", "default": "."},
                    },
                    "required": ["query"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        query = str(arguments.get("query") or "").strip().lower()
        if not query:
            return json.dumps({"error": "Empty query"}, ensure_ascii=False)
        try:
            base = _safe_resolve(root, str(arguments.get("path") or "."))
            matches: list[dict[str, Any]] = []
            for file_path in base.rglob("*"):
                if any(part in IGNORED_DIRS for part in file_path.parts):
                    continue
                if not file_path.is_file() or file_path.stat().st_size > 512_000:
                    continue
                try:
                    text = file_path.read_text(encoding="utf-8", errors="ignore")
                except Exception:
                    continue
                for line_no, line in enumerate(text.splitlines(), 1):
                    if query in line.lower():
                        matches.append(
                            {
                                "path": str(file_path.relative_to(root)),
                                "line": line_no,
                                "text": line.strip()[:180],
                            }
                        )
                        if len(matches) >= 30:
                            return json.dumps({"query": query, "matches": matches}, ensure_ascii=False)
            return json.dumps({"query": query, "matches": matches}, ensure_ascii=False)
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


class WriteFileTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = True

    @property
    def name(self) -> str:
        return "write_file"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Create or overwrite a text/code file inside the bound local workspace.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Relative path to file"},
                        "content": {"type": "string", "description": "Full file content"},
                    },
                    "required": ["path", "content"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        try:
            target = _safe_resolve(root, str(arguments.get("path") or ""), allow_git_internals=False)
            target.parent.mkdir(parents=True, exist_ok=True)
            content = str(arguments.get("content") or "")
            target.write_text(content, encoding="utf-8")
            return json.dumps(
                {"ok": True, "path": str(target.relative_to(root)), "bytes": len(content.encode("utf-8"))},
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


class EditFileTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = True

    @property
    def name(self) -> str:
        return "edit_file"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Perform a surgical exact-text replacement inside an existing file without rewriting the whole file. "
                    "Always read_file first to copy the exact target snippet."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Relative path to file"},
                        "target": {"type": "string", "description": "Exact existing text to replace"},
                        "replacement": {"type": "string", "description": "New text to replace target with"},
                        "replace_all": {
                            "type": "boolean",
                            "description": "Replace all occurrences (default false: requires unique match)",
                            "default": False,
                        },
                    },
                    "required": ["path", "target", "replacement"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        try:
            target_path = _safe_resolve(root, str(arguments.get("path") or ""), allow_git_internals=False)
            if not target_path.is_file():
                return json.dumps({"error": f"File not found: {arguments.get('path')}"}, ensure_ascii=False)
            needle = str(arguments.get("target") or "")
            replacement = str(arguments.get("replacement") or "")
            replace_all = bool(arguments.get("replace_all", False))
            if not needle:
                return json.dumps({"error": "target text must not be empty"}, ensure_ascii=False)
            original = target_path.read_text(encoding="utf-8", errors="replace")
            count = original.count(needle)
            if count == 0:
                return json.dumps(
                    {"error": "target text not found in file; call read_file to verify exact whitespace"},
                    ensure_ascii=False,
                )
            if count > 1 and not replace_all:
                return json.dumps(
                    {"error": f"target text matched {count} times; provide more surrounding context or set replace_all=true"},
                    ensure_ascii=False,
                )
            updated = original.replace(needle, replacement) if replace_all else original.replace(needle, replacement, 1)
            target_path.write_text(updated, encoding="utf-8")
            return json.dumps(
                {
                    "ok": True,
                    "path": str(target_path.relative_to(root)).replace("\\", "/"),
                    "replacements": count if replace_all else 1,
                },
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


class RunCommandTool(ToolAdapter):
    category = "workspace"
    requires_confirmation = True

    @property
    def name(self) -> str:
        return "run_command"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Run a shell command inside the bound local workspace directory.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "command": {"type": "string", "description": "Shell command to execute"},
                    },
                    "required": ["command"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        cmd = str(arguments.get("command") or "").strip()
        if not cmd:
            return json.dumps({"error": "Empty command"}, ensure_ascii=False)
        if _is_dangerous_command(cmd):
            return json.dumps(
                {"error": "Blocked potentially destructive shell command for workspace safety"},
                ensure_ascii=False,
            )
        proc: subprocess.Popen[bytes] | None = None
        try:
            popen_kwargs: dict[str, Any] = {
                "shell": True,
                "cwd": str(root),
                "stdout": subprocess.PIPE,
                "stderr": subprocess.PIPE,
            }
            if sys.platform == "win32":
                popen_kwargs["creationflags"] = subprocess.CREATE_NEW_PROCESS_GROUP
            else:
                popen_kwargs["start_new_session"] = True
            proc = subprocess.Popen(cmd, **popen_kwargs)
            comm_task = asyncio.create_task(asyncio.to_thread(proc.communicate))
            try:
                stdout_b, stderr_b = await asyncio.wait_for(asyncio.shield(comm_task), timeout=30.0)
            except asyncio.TimeoutError:
                _kill_process_tree(proc)
                with contextlib.suppress(Exception):
                    await asyncio.wait_for(comm_task, timeout=2.0)
                return json.dumps({"error": "Command timed out after 30s"}, ensure_ascii=False)
            except asyncio.CancelledError:
                _kill_process_tree(proc)
                with contextlib.suppress(Exception):
                    await asyncio.wait_for(comm_task, timeout=2.0)
                raise
            return json.dumps(
                {
                    "exit_code": proc.returncode,
                    "stdout": (stdout_b or b"").decode("utf-8", errors="replace")[:12_000],
                    "stderr": (stderr_b or b"").decode("utf-8", errors="replace")[:6_000],
                },
                ensure_ascii=False,
            )
        except asyncio.CancelledError:
            raise
        except Exception as exc:
            if proc is not None:
                _kill_process_tree(proc)
            return json.dumps({"error": str(exc)}, ensure_ascii=False)
