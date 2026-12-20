# Feature Specification: Codex Advanced Workbench (003)

**Feature Branch**: `003-codex-advanced-workbench`  
**Created**: 2026-12-20  
**Status**: Approved by User  

## Goals & User Stories

### M1 · Agent 工程内核升级
- **US-1 (`edit_file`)**: As a developer, I want the Agent to perform surgical exact-match text replacements (`edit_file`) instead of overwriting entire files, respecting `approval_mode` (`ask` / `auto` / `read_only`).
- **US-2 (Context Compaction `/compact`)**: As a user in a long conversation, I want to trigger `/compact` (or click a Compact button) to summarize earlier turns into a compact system summary so context quality stays high without hard-truncating critical decisions.
- **US-3 (Session Goals / Tasks)**: As a user working on multi-step tasks, I want a session-level Goals checklist that both I and the Agent (`manage_goals` tool) can update and view live above the chat thread.

### M2 · Git 红绿 Diff 审查台 & 工作区文件树
- **US-4 (Per-File Git Diff & Actions)**: As a developer, I want to click any changed file in RightRail `Changes` to inspect a red/green syntax-highlighted line-level Diff in Canvas, and Stage, Unstage, Revert, or Commit directly from the UI.
- **US-5 (Workspace File Tree & Direct Save)**: As a developer, I want an expandable workspace file tree in RightRail where clicking any file opens it in Canvas, and editing + saving writes changes safely back to disk.

### M3 · Visualize 交互图表与 DOCX 交付
- **US-6 (`visualize_data`)**: As an analyst, I want the Agent to generate interactive charts (`bar`, `line`, `pie`) and filterable data tables via `visualize_data`, surfaced in RightRail `Outputs` and rendered interactively in Canvas.
- **US-7 (DOCX Export)**: As a researcher, I want to export Markdown/Deep Research reports directly to `.docx` via `POST /api/export/docx`.

### M4 · Live 预览、规则在线编辑与插件模板市场
- **US-8 (Canvas Live URL Preview)**: As a frontend developer, I want to preview `http://localhost:*` live inside Canvas (`iframe`) alongside my chat.
- **US-9 (Online `AGENTS.md` & `SKILL.md` Editing)**: As a project owner, I want to click `AGENTS.md` in the Context tab to edit & save it in Canvas, and create new `.agents/skills/<name>/SKILL.md` skills from the UI.
- **US-10 (MCP / Plugin Template Marketplace)**: As a user, I want 1-click official MCP/plugin templates (Filesystem, GitHub, Fetch, SQLite, Playwright) inside `PluginModal`.

## Functional Requirements & Contracts
- All workspace file read/write/tree operations MUST enforce `relative_to(workspace_root)` path-escape protection.
- `edit_file` and `git/action` (`revert`, `commit`) MUST validate inputs and return clear structured JSON errors on mismatch.
- `POST /api/export/docx` MUST generate valid OOXML `.docx` bytes using `python-docx`.
- All existing 15 backend `pytest` tests and new `003` tests MUST pass; frontend `npm run build` MUST pass with 0 TypeScript errors.
