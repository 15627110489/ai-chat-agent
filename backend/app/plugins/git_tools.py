"""Git worker helper and Agent tools (git_status, git_diff, git_log, git_commit)."""

from __future__ import annotations

import asyncio
import json
import subprocess
from pathlib import Path
from typing import Any

from app.plugins import ToolAdapter
from app.plugins.workspace_tools import _resolve_root

DIFF_INLINE_LIMIT = 120_000


def _truncate_patch_safely(patch: str, limit: int = DIFF_INLINE_LIMIT) -> tuple[str, bool]:
    if len(patch) <= limit:
        return patch, False
    idx = patch.rfind("\ndiff --git ", 0, limit)
    cutoff = (idx + 1) if idx >= 0 else 0
    return patch[:cutoff], True


def _inspect_untracked_file(root: Path, rel_path: str) -> tuple[int, bool]:
    """Return (line_count, is_binary) for an untracked file inside root."""
    candidate = root / rel_path
    try:
        if candidate.is_symlink():
            return 0, False
        target = candidate.resolve()
        target.relative_to(root)
        if not target.is_file():
            return 0, False
        with target.open("rb") as stream:
            sample = stream.read(64_000)
        if b"\0" in sample:
            return 0, True
        return len(sample.decode("utf-8", errors="replace").splitlines()), False
    except Exception:
        return 0, False


async def _run_git(cwd: Path, args: list[str], timeout: int = 15) -> tuple[int, str, str]:
    def _sync_run() -> tuple[int, str, str]:
        try:
            cp = subprocess.run(
                ["git", "-c", "core.quotepath=false", *args],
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
    _, status_out, _ = await _run_git(root, ["status", "--porcelain=v1", "-z", "--no-renames", "-uall"])
    code_head, _, _ = await _run_git(root, ["rev-parse", "--verify", "HEAD"])
    has_head = code_head == 0

    # Parse per-file additions/deletions via --numstat (staged + unstaged)
    numstat_map: dict[str, list[int]] = {}
    scopes: dict[str, dict[str, Any]] = {}
    for scope, flags in (("unstaged", []), ("staged", ["--cached"])):
        _, ns_out, _ = await _run_git(root, ["diff", *flags, "--numstat", "-z", "--no-renames"])
        stats = {}
        for ns_line in ns_out.split("\0"):
            parts = ns_line.split("\t", 2)
            if len(parts) < 3:
                continue
            add_s, del_s, p = parts
            adds = int(add_s) if add_s.isdigit() else 0
            dels = int(del_s) if del_s.isdigit() else 0
            entry = numstat_map.setdefault(p, [0, 0])
            entry[0] += adds
            entry[1] += dels
            stats[p] = {"additions": adds, "deletions": dels, "binary": add_s == "-"}
        scopes[scope] = {"stats": stats, "files": []}

    all_stats: dict[str, dict[str, Any]] = {}
    if has_head:
        _, head_ns_out, _ = await _run_git(root, ["diff", "HEAD", "--numstat", "-z", "--no-renames"])
        for ns_line in head_ns_out.split("\0"):
            parts = ns_line.split("\t", 2)
            if len(parts) < 3:
                continue
            add_s, del_s, p = parts
            all_stats[p] = {
                "additions": int(add_s) if add_s.isdigit() else 0,
                "deletions": int(del_s) if del_s.isdigit() else 0,
                "binary": add_s == "-",
            }

    files: list[dict[str, Any]] = []
    all_files: list[dict[str, Any]] = []
    total_additions = 0
    total_deletions = 0
    for line in status_out.split("\0"):
        if len(line) < 4:
            continue
        xy = line[:2]
        rel_path = line[3:]
        is_untracked = xy == "??"
        untracked_adds, untracked_bin = (
            _inspect_untracked_file(root, rel_path) if is_untracked else (0, False)
        )
        for scope, flag in (("staged", xy[0]), ("unstaged", xy[1])):
            if flag == " " or (scope == "staged" and flag == "?"):
                continue
            section = scopes[scope]
            file_stat = (
                {"additions": untracked_adds, "deletions": 0, "binary": untracked_bin}
                if is_untracked
                else section["stats"].get(rel_path, {})
            )
            section["files"].append({
                "path": rel_path,
                "status": "??" if is_untracked else flag,
                "staged": scope == "staged",
                **file_stat,
            })
        staged = xy[0] not in (" ", "?")
        status_label = xy.strip() or "M"
        if is_untracked:
            adds, dels, is_bin = untracked_adds, 0, untracked_bin
        else:
            adds, dels = numstat_map.get(rel_path, [0, 0])
            is_bin = bool(
                all_stats.get(rel_path, {}).get("binary")
                or scopes["unstaged"]["stats"].get(rel_path, {}).get("binary")
                or scopes["staged"]["stats"].get(rel_path, {}).get("binary")
            )
        total_additions += adds
        total_deletions += dels
        entry_dict: dict[str, Any] = {
            "path": rel_path,
            "status": status_label,
            "staged": staged,
            "additions": adds,
            "deletions": dels,
            "binary": is_bin,
        }
        files.append(entry_dict)

        all_stat = all_stats.get(rel_path) if (has_head and not is_untracked) else None
        all_files.append({
            "path": rel_path,
            "status": status_label,
            "staged": staged,
            "additions": all_stat["additions"] if all_stat else adds,
            "deletions": all_stat["deletions"] if all_stat else dels,
            "binary": all_stat["binary"] if all_stat else is_bin,
        })

    _, diff_unstaged, _ = await _run_git(root, ["diff", "--no-color", "--no-renames"])
    _, diff_staged, _ = await _run_git(root, ["diff", "--cached", "--no-color", "--no-renames"])
    for scope, patch in (("unstaged", diff_unstaged), ("staged", diff_staged)):
        section = scopes[scope]
        del section["stats"]
        trimmed_patch, patch_truncated = _truncate_patch_safely(patch)
        section["diff"] = trimmed_patch
        section["truncated"] = patch_truncated or len(section["files"]) > 200
        section["files"] = section["files"][:200]

    if has_head:
        _, diff_all_raw, _ = await _run_git(root, ["diff", "HEAD", "--no-color", "--no-renames"])
    else:
        diff_all_raw = "\n".join(p for p in (diff_staged.strip(), diff_unstaged.strip()) if p)
    trimmed_all, all_truncated = _truncate_patch_safely(diff_all_raw)
    scopes["all"] = {
        "files": all_files[:200],
        "diff": trimmed_all,
        "truncated": all_truncated or len(all_files) > 200,
    }

    combined_diff = "\n".join(p for p in (diff_staged.strip(), diff_unstaged.strip()) if p)
    if len(combined_diff) > DIFF_INLINE_LIMIT:
        combined_diff, _ = _truncate_patch_safely(combined_diff)
        combined_diff = combined_diff + "\n... [diff truncated]"

    _, log_out, _ = await _run_git(root, ["log", "-n", "5", "--oneline"])
    recent_commits = [line.strip() for line in log_out.splitlines() if line.strip()]

    code_rm, remote_out, _ = await _run_git(root, ["remote", "get-url", "origin"])
    remote_url = ""
    if code_rm == 0 and remote_out.strip():
        raw_rm = remote_out.strip()
        if raw_rm.startswith("git@github.com:"):
            raw_rm = "https://github.com/" + raw_rm[len("git@github.com:"):]
        if raw_rm.endswith(".git"):
            raw_rm = raw_rm[:-4]
        remote_url = raw_rm

    return {
        "is_git_repo": True,
        "branch": branch,
        "remote_url": remote_url,
        "files": files[:200],
        "total_changes": len(files),
        "total_additions": total_additions,
        "total_deletions": total_deletions,
        "diff": combined_diff,
        "scopes": scopes,
        "recent_commits": recent_commits,
    }


async def get_file_git_diff(workspace_path: str, rel_path: str, scope: str | None = None) -> dict[str, Any]:
    """Return unified diff for a specific file (including untracked file preview as added lines)."""
    root = Path(workspace_path.strip()).resolve()
    patches: list[str] = []
    if scope == "all":
        code_head, _, _ = await _run_git(root, ["rev-parse", "--verify", "HEAD"])
        if code_head == 0:
            _, patch, _ = await _run_git(root, [
                "--literal-pathspecs", "diff", "HEAD", "--no-color", "--no-renames", "--", rel_path,
            ])
            if patch:
                patches.append(patch.rstrip("\n"))
        else:
            for flags in (["--cached"], []):
                _, patch, _ = await _run_git(root, [
                    "--literal-pathspecs", "diff", *flags, "--no-color", "--no-renames", "--", rel_path,
                ])
                if patch:
                    patches.append(patch.rstrip("\n"))
    else:
        for name, flags in (("staged", ["--cached"]), ("unstaged", [])):
            if scope is not None and scope != name:
                continue
            _, patch, _ = await _run_git(root, [
                "--literal-pathspecs", "diff", *flags, "--no-color", "--no-renames", "--", rel_path,
            ])
            if patch:
                patches.append(patch.rstrip("\n"))
    combined = "\n".join(patches)
    if not combined and scope != "staged":
        code, status, _ = await _run_git(root, [
            "--literal-pathspecs", "status", "--porcelain=v1", "-z", "-uall", "--", rel_path,
        ])
        entries = [e for e in status.split("\0") if e]
        if code != 0 or not any(e.startswith("?? ") and e[3:] == rel_path for e in entries):
            return {"path": rel_path, "diff": "(no diff)"}
        target = (root / rel_path).resolve()
        try:
            target.relative_to(root)
            if target.is_file() and not (root / rel_path).is_symlink():
                with target.open("rb") as stream:
                    sample = stream.read(64_000)
                if b"\0" in sample:
                    return {"path": rel_path, "diff": "(binary)"}
                lines = sample.decode("utf-8", errors="replace").splitlines()[:400]
                if not lines:
                    return {"path": rel_path, "diff": "(empty file)"}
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
        args = ["--literal-pathspecs", "add", "--", rel_path] if rel_path else ["add", "-A"]
    elif action == "unstage":
        args = ["--literal-pathspecs", "reset", "HEAD", "--", rel_path] if rel_path else ["reset", "HEAD"]
    elif action == "revert":
        if not rel_path:
            return {"ok": False, "error": "rel_path is required for revert"}
        # Restore one exact tracked file from the index. Never delete a new file.
        code, tracked, _ = await _run_git(root, [
            "--literal-pathspecs", "ls-files", "-z", "--", rel_path,
        ])
        if code != 0 or tracked != rel_path + "\0":
            return {"ok": False, "error": "仅可撤销单个已跟踪文件的工作区修改"}
        args = ["--literal-pathspecs", "restore", "--worktree", "--", rel_path]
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
