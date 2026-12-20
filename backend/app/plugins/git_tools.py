"""Git worker helper and Agent tools (git_status, git_diff, git_log, git_commit)."""

from __future__ import annotations

import asyncio
import json
import subprocess
from pathlib import Path
from typing import Any

from app.plugins import ToolAdapter
from app.plugins.workspace_tools import _resolve_root


async def _run_git(cwd: Path, args: list[str], timeout: int = 15) -> tuple[int, str, str]:
    def _sync_run() -> tuple[int, str, str]:
        try:
            cp = subprocess.run(
                ["git", *args],
                cwd=str(cwd),
                capture_output=True,
                timeout=timeout,
            )
            return (
                int(cp.returncode),
                cp.stdout.decode("utf-8", errors="replace"),
                cp.stderr.decode("utf-8", errors="replace"),
            )
        except subprocess.TimeoutExpired:
            return -1, "", "git command timed out"
        except FileNotFoundError:
            return -1, "", "git executable not found"

    return await asyncio.to_thread(_sync_run)


async def get_workspace_git_summary(workspace_path: str) -> dict[str, Any]:
    """Return structured Git branch, changed files list, and unified diff for a workspace."""
    if not workspace_path or not workspace_path.strip():
        return {"is_git_repo": False, "error": "No workspace path bound"}
    root = Path(workspace_path.strip()).resolve()
    if not root.exists() or not root.is_dir():
        return {"is_git_repo": False, "error": "Workspace directory does not exist"}

    code_wt, wt_out, err = await _run_git(root, ["rev-parse", "--is-inside-work-tree"])
    if code_wt != 0 or wt_out.strip().lower() != "true":
        return {"is_git_repo": False, "error": err.strip() or "Not a git repository"}

    code_br, branch_out, _ = await _run_git(root, ["symbolic-ref", "--short", "HEAD"])
    if code_br != 0:
        _, branch_out, _ = await _run_git(root, ["rev-parse", "--abbrev-ref", "HEAD"])
    branch = branch_out.strip() or "HEAD"
    _, status_out, _ = await _run_git(root, ["status", "--porcelain=v1", "-uall"])
    files: list[dict[str, Any]] = []
    for line in status_out.splitlines():
        if len(line) < 4:
            continue
        xy = line[:2]
        rel_path = line[3:].strip().strip('"')
        staged = xy[0] not in (" ", "?")
        status_label = xy.strip() or "M"
        files.append({"path": rel_path, "status": status_label, "staged": staged})

    _, diff_unstaged, _ = await _run_git(root, ["diff", "--no-color"])
    _, diff_staged, _ = await _run_git(root, ["diff", "--cached", "--no-color"])
    combined_diff = "\n".join(p for p in (diff_staged.strip(), diff_unstaged.strip()) if p)
    if len(combined_diff) > 60_000:
        combined_diff = combined_diff[:60_000] + "\n... [diff truncated]"

    _, log_out, _ = await _run_git(root, ["log", "-n", "5", "--oneline"])
    recent_commits = [line.strip() for line in log_out.splitlines() if line.strip()]

    return {
        "is_git_repo": True,
        "branch": branch,
        "files": files[:200],
        "total_changes": len(files),
        "diff": combined_diff,
        "recent_commits": recent_commits,
    }


async def get_file_git_diff(workspace_path: str, rel_path: str) -> dict[str, Any]:
    """Return unified diff for a specific file (including untracked file preview as added lines)."""
    root = Path(workspace_path.strip()).resolve()
    _, staged, _ = await _run_git(root, ["diff", "--cached", "--no-color", "--", rel_path])
    _, unstaged, _ = await _run_git(root, ["diff", "--no-color", "--", rel_path])
    combined = "\n".join(p for p in (staged.strip(), unstaged.strip()) if p)
    if not combined:
        target = (root / rel_path).resolve()
        try:
            target.relative_to(root)
            if target.is_file():
                lines = target.read_text(encoding="utf-8", errors="replace").splitlines()[:400]
                header = f"diff --git a/{rel_path} b/{rel_path}\nnew file\n--- /dev/null\n+++ b/{rel_path}\n@@ -0,0 +1,{len(lines)} @@"
                combined = header + "\n" + "\n".join(f"+{l}" for l in lines)
        except Exception:
            pass
    return {"path": rel_path, "diff": combined or "(no diff)"}


async def run_git_action(
    workspace_path: str,
    action: str,
    rel_path: str | None = None,
    message: str | None = None,
) -> dict[str, Any]:
    """Execute a safe Git UI action: stage, unstage, revert, or commit."""
    root = Path(workspace_path.strip()).resolve()
    if action == "stage":
        args = ["add", "--", rel_path] if rel_path else ["add", "-A"]
    elif action == "unstage":
        args = ["reset", "HEAD", "--", rel_path] if rel_path else ["reset", "HEAD"]
    elif action == "revert":
        if not rel_path:
            return {"ok": False, "error": "rel_path is required for revert"}
        # Check if untracked vs tracked
        _, st, _ = await _run_git(root, ["status", "--porcelain", "--", rel_path])
        if st.startswith("??"):
            target = (root / rel_path).resolve()
            target.relative_to(root)
            if target.is_file():
                target.unlink()
            return {"ok": True, "output": f"Removed untracked file {rel_path}"}
        args = ["checkout", "--", rel_path]
    elif action == "commit":
        msg = (message or "").strip()
        if not msg:
            return {"ok": False, "error": "Commit message is required"}
        args = ["commit", "-m", msg]
    else:
        return {"ok": False, "error": f"Unknown git action: {action}"}

    code, out, err = await _run_git(root, args)
    if code != 0:
        return {"ok": False, "error": (err or out).strip() or f"git {action} failed"}
    return {"ok": True, "output": (out or err).strip() or "ok"}


class GitStatusTool(ToolAdapter):
    category = "git"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "git_status"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Inspect current Git branch and modified/untracked files in the workspace.",
                "parameters": {"type": "object", "properties": {}},
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        summary = await get_workspace_git_summary(str(root))
        summary.pop("diff", None)
        return json.dumps(summary, ensure_ascii=False)


class GitDiffTool(ToolAdapter):
    category = "git"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "git_diff"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Show unified git diff for the workspace or a specific file.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "path": {"type": "string", "description": "Optional relative file path"},
                        "staged": {"type": "boolean", "default": False},
                    },
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        args = ["diff", "--no-color"]
        if arguments.get("staged"):
            args.append("--cached")
        rel_path = str(arguments.get("path") or "").strip()
        if rel_path:
            args.extend(["--", rel_path])
        code, out, err = await _run_git(root, args)
        if code != 0:
            return json.dumps({"error": err.strip() or "git diff failed"}, ensure_ascii=False)
        return json.dumps({"diff": out[:20000] or "(no diff)"}, ensure_ascii=False)


class GitLogTool(ToolAdapter):
    category = "git"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "git_log"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "View recent Git commit history in the workspace.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "limit": {"type": "integer", "default": 10},
                    },
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        limit = max(1, min(30, int(arguments.get("limit") or 10)))
        code, out, err = await _run_git(root, ["log", f"-n{limit}", "--oneline", "--decorate"])
        if code != 0:
            return json.dumps({"error": err.strip() or "git log failed"}, ensure_ascii=False)
        return json.dumps({"commits": [l for l in out.splitlines() if l.strip()]}, ensure_ascii=False)


class GitCommitTool(ToolAdapter):
    category = "git"
    requires_confirmation = True

    @property
    def name(self) -> str:
        return "git_commit"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": "Stage all changes (or specified paths) and create a Git commit.",
                "parameters": {
                    "type": "object",
                    "properties": {
                        "message": {"type": "string", "description": "Commit message"},
                        "paths": {
                            "type": "array",
                            "items": {"type": "string"},
                            "description": "Optional specific files to stage; omit to stage all changes",
                        },
                    },
                    "required": ["message"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        root = _resolve_root(context)
        msg = str(arguments.get("message") or "").strip()
        if not msg:
            return json.dumps({"error": "Commit message is required"}, ensure_ascii=False)
        paths = arguments.get("paths") or []
        add_args = ["add", "--", *paths] if paths else ["add", "-A"]
        c1, _, e1 = await _run_git(root, add_args)
        if c1 != 0:
            return json.dumps({"error": f"git add failed: {e1.strip()}"}, ensure_ascii=False)
        c2, out2, e2 = await _run_git(root, ["commit", "-m", msg])
        if c2 != 0:
            return json.dumps({"error": (e2 or out2).strip()}, ensure_ascii=False)
        return json.dumps({"committed": True, "output": out2.strip()}, ensure_ascii=False)
