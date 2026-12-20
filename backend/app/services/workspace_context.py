"""Workspace context discovery: hierarchical AGENTS.md/CLAUDE.md, progressive SKILL.md, and Codex XML prompt."""

from __future__ import annotations

import re
from pathlib import Path
from typing import Any

MAX_INSTRUCTION_BYTES = 32 * 1024  # 32 KiB cap matching Codex
INSTRUCTION_FILENAMES = ("AGENTS.md", "AGENTS.override.md", "CLAUDE.md")
SKILL_SEARCH_SUBDIRS = (
    ".agents/skills",
    ".codex/skills",
    "skills",
)


def _find_git_root(start: Path) -> Path | None:
    curr = start.resolve()
    for parent in (curr, *curr.parents):
        if (parent / ".git").exists():
            return parent
    return None


def discover_instruction_files(workspace_path: str) -> list[dict[str, Any]]:
    """Discover AGENTS.md / AGENTS.override.md / CLAUDE.md from git root down to workspace_path (32 KiB cap)."""
    if not workspace_path or not workspace_path.strip():
        return []
    root = Path(workspace_path.strip()).resolve()
    if not root.exists() or not root.is_dir():
        return []

    git_root = _find_git_root(root)
    dirs_to_scan: list[Path] = []
    if git_root and git_root != root:
        rel_parts = root.relative_to(git_root).parts
        curr = git_root
        dirs_to_scan.append(curr)
        for part in rel_parts:
            curr = curr / part
            dirs_to_scan.append(curr)
    else:
        dirs_to_scan.append(root)

    found: list[dict[str, Any]] = []
    used_bytes = 0
    seen_paths: set[str] = set()

    for directory in dirs_to_scan:
        for fname in INSTRUCTION_FILENAMES:
            candidate = directory / fname
            if not candidate.is_file():
                continue
            key = str(candidate.resolve()).lower()
            if key in seen_paths:
                continue
            seen_paths.add(key)
            try:
                raw_text = candidate.read_text(encoding="utf-8", errors="replace").strip()
            except OSError:
                continue
            if not raw_text:
                continue
            encoded = raw_text.encode("utf-8")
            remaining = MAX_INSTRUCTION_BYTES - used_bytes
            if remaining <= 0:
                break
            truncated = False
            if len(encoded) > remaining:
                raw_text = encoded[:remaining].decode("utf-8", errors="ignore") + "\n...[truncated at 32KiB]"
                truncated = True
                byte_len = remaining
            else:
                byte_len = len(encoded)
            used_bytes += byte_len
            try:
                rel_display = str(candidate.relative_to(git_root or root)).replace("\\", "/")
            except ValueError:
                rel_display = candidate.name
            found.append(
                {
                    "name": fname,
                    "path": str(candidate),
                    "relative_path": rel_display,
                    "bytes": byte_len,
                    "truncated": truncated,
                    "content": raw_text,
                }
            )
    return found


def _parse_skill_frontmatter(text: str, fallback_name: str) -> tuple[str, str]:
    """Extract YAML frontmatter name & description from SKILL.md without external YAML dependency."""
    name = fallback_name
    description = ""
    match = re.match(r"^---\s*\n(.*?)\n---", text, re.DOTALL)
    if match:
        block = match.group(1)
        m_name = re.search(r"^name\s*:\s*(.+)$", block, re.MULTILINE)
        if m_name:
            name = m_name.group(1).strip().strip('"').strip("'")
        m_desc = re.search(r"^description\s*:\s*(.+)$", block, re.MULTILINE)
        if m_desc:
            description = m_desc.group(1).strip().strip('"').strip("'")
    if not description:
        # Fallback to first non-heading non-empty line
        for line in text.splitlines():
            s = line.strip()
            if s and not s.startswith("#") and s != "---":
                description = s[:180]
                break
    return name, description


def discover_skills(workspace_path: str) -> list[dict[str, Any]]:
    """Scan workspace skill folders for SKILL.md files and return progressive metadata only."""
    if not workspace_path or not workspace_path.strip():
        return []
    root = Path(workspace_path.strip()).resolve()
    if not root.exists() or not root.is_dir():
        return []

    skills: list[dict[str, Any]] = []
    seen_names: set[str] = set()

    for subdir in SKILL_SEARCH_SUBDIRS:
        base = root / subdir
        if not base.is_dir():
            continue
        for child in sorted(base.iterdir(), key=lambda p: p.name.lower()):
            skill_file = child / "SKILL.md" if child.is_dir() else None
            if not skill_file or not skill_file.is_file():
                continue
            try:
                content = skill_file.read_text(encoding="utf-8", errors="replace")
            except OSError:
                continue
            name, desc = _parse_skill_frontmatter(content, child.name)
            if name.lower() in seen_names:
                continue
            seen_names.add(name.lower())
            skills.append(
                {
                    "name": name,
                    "description": desc,
                    "path": str(skill_file),
                    "relative_path": str(skill_file.relative_to(root)).replace("\\", "/"),
                }
            )
    return skills


def read_skill_body(skill_name: str, workspace_path: str) -> dict[str, Any]:
    """Read full SKILL.md instructions for a named skill on demand."""
    target_lower = skill_name.strip().lower()
    for sk in discover_skills(workspace_path):
        if sk["name"].lower() == target_lower or Path(sk["path"]).parent.name.lower() == target_lower:
            p = Path(sk["path"])
            text = p.read_text(encoding="utf-8", errors="replace")
            return {
                "name": sk["name"],
                "relative_path": sk["relative_path"],
                "content": text[:24000],
            }
    return {"error": f"Skill '{skill_name}' not found in workspace"}


def build_codex_system_prompt(
    workspace_path: str,
    instructions: list[dict[str, Any]],
    skills: list[dict[str, Any]],
) -> str:
    """Build concise XML-structured Codex Agent system prompt for bound workspaces."""
    if not workspace_path:
        return ""

    sections = [
        "<role>\n"
        "你是一个本地工程级自主 AI Agent（Codex 工作台模式），能够直接检查代码库、执行工具、分析 Git 变更、进行深度研究与多步骤验证。\n"
        "</role>",
        "<tool_policy>\n"
        "- 先读后改（Read before write）：修改任何文件前，先用 list_dir / search_files / read_file 确认真实路径与现有内容，严禁凭空猜测或捏造路径。\n"
        "- 改完必验（Validate before finishing）：完成代码或配置改动后，优先通过 run_command 或 git_diff 验证变更正确性。\n"
        "- 渐进式技能（Progressive Skills）：如果下方列出的技能与当前任务相关，先调用 read_skill 读取完整指令再执行。\n"
        "- 精简直接：回答聚焦事实与结果，引用真实文件路径和行号。\n"
        "</tool_policy>",
        f"<workspace>\n当前绑定本地工程目录：{workspace_path}\n"
        "可用工程工具：list_dir, read_file, search_files, write_file, run_command, git_status, git_diff, git_log, git_commit, read_skill。\n"
        "</workspace>",
    ]

    if instructions:
        inst_blocks = []
        for item in instructions:
            inst_blocks.append(f"### {item['relative_path']}\n{item['content']}")
        sections.append("<project_instructions>\n" + "\n\n".join(inst_blocks) + "\n</project_instructions>")

    if skills:
        skill_lines = [f"- `{s['name']}` ({s['relative_path']}): {s['description']}" for s in skills]
        sections.append(
            "<available_skills>\n"
            "以下技能位于当前工作区，需要时请调用 `read_skill(name)` 读取完整指南：\n"
            + "\n".join(skill_lines)
            + "\n</available_skills>"
        )

    return "\n\n".join(sections)
