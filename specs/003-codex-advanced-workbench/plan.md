# Implementation Plan: Codex Advanced Workbench (003)

## Architecture & File Changes

### Backend (`backend/app/`)
1. **Database (`db.py`) & Schemas (`schemas.py`)**
   - Add `compacted_summary TEXT NOT NULL DEFAULT ''` and `goals_json TEXT NOT NULL DEFAULT '[]'` to `sessions` (with idempotent `MIGRATION_COLUMNS`).
   - Expose `goals: list[dict]` and `compacted_summary: str` on `SessionSummary`/`SessionDetail`.
2. **M1 Tools & Routes**
   - `plugins/workspace_tools.py`: Add `EditFileTool` (`edit_file(path, target, replacement, replace_all=False)`).
   - `plugins/goals_tool.py` (NEW): Add `ManageGoalsTool` (`manage_goals(action, goals)`).
   - `routers/chat.py`: Add `POST /api/sessions/{session_id}/compact` and `PUT /api/sessions/{session_id}/goals`.
   - `services/chat_service.py`: Inject `compacted_summary` and active `goals` into system context when present.
3. **M2 Git Actions & File Tree/Write**
   - `plugins/git_tools.py`: Add `get_file_git_diff(workspace_path, rel_path)` and `run_git_action(workspace_path, action, path, message)`.
   - `routers/projects.py`: Add `GET /api/projects/{id}/tree`, `PUT /api/projects/{id}/file`, `POST /api/projects/{id}/skills`, `GET /api/projects/{id}/git/diff`, `POST /api/projects/{id}/git/action`.
4. **M3 Visualize & DOCX Export**
   - `plugins/visualize_tool.py` (NEW): `VisualizeDataTool` (`visualize_data`).
   - `routers/media.py`: Add `POST /api/export/docx` using `python-docx`.
   - `plugins/__init__.py`: Register `EditFileTool`, `ManageGoalsTool`, `VisualizeDataTool`.

### Frontend (`frontend/src/`)
1. **Types & API Client (`types/index.ts`, `api/client.ts`)**: Add GoalItem, FileTreeNode, chart spec, git action/diff, file save, skill create, session compact, docx export APIs.
2. **CanvasPanel (`components/CanvasPanel.tsx`)**:
   - Red/green line-level Diff viewer (`language === 'diff'`)
   - Interactive SVG Bar/Line/Pie Chart & Filterable Table renderer (`language === 'chart'`)
   - Live URL Preview iframe (`language === 'url'`)
   - Save to Workspace button (when `filePath` & `projectId` present) + Export DOCX button (when `language === 'markdown'`).
3. **RightRail (`components/RightRail.tsx`)**:
   - `Changes` tab: Click file -> open red/green Diff in Canvas, Stage/Unstage/Revert buttons, inline Commit box.
   - `Files` tab (or inside `Context`): Expandable workspace file tree -> click to open/edit in Canvas.
   - `Context` tab: Click `AGENTS.md` to edit in Canvas, inline `+ New Skill` creator, `Live Preview (localhost)` launcher.
   - `Outputs` tab: Auto-collect `visualize_data` chart artifacts into Outputs.
4. **ChatView (`components/ChatView.tsx`)**:
   - Collapsible **Goals** checklist bar above messages + `/compact` slash command & header Compact button.
5. **PluginModal (`components/PluginModal.tsx`)**:
   - Built-in **模板市场 (Templates)** tab with 1-click install for popular MCP servers & OpenAPI templates.
