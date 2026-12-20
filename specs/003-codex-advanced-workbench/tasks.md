# Tasks: Codex Advanced Workbench (003)

## Phase 1: M1 Agent 工程内核升级
- [X] T001 Add `compacted_summary` & `goals_json` columns/migrations in `backend/app/db.py` and schemas in `backend/app/schemas.py`
- [X] T002 Implement `EditFileTool` in `backend/app/plugins/workspace_tools.py` and `ManageGoalsTool` in `backend/app/plugins/goals_tool.py`
- [X] T003 Add `POST /api/sessions/{id}/compact` and `PUT /api/sessions/{id}/goals` in `backend/app/routers/chat.py`, inject summary & goals in `chat_service.py`
- [X] T004 Add Goals progress bar & `/compact` action in `frontend/src/components/ChatView.tsx`

## Phase 2: M2 Git 红绿 Diff 审查台 & 工作区文件树
- [X] T005 Add per-file diff & `stage`/`unstage`/`revert`/`commit` helpers in `backend/app/plugins/git_tools.py`
- [X] T006 Add `/tree`, `PUT /file`, `/git/diff`, `/git/action`, and `POST /skills` endpoints in `backend/app/routers/projects.py`
- [X] T007 Upgrade `RightRail.tsx` with per-file Diff open, Stage/Revert/Commit controls, and expandable Workspace File Tree

## Phase 3: M3 Visualize 交互图表与 DOCX 交付
- [X] T008 Implement `VisualizeDataTool` in `backend/app/plugins/visualize_tool.py` and register M1/M3 tools in `backend/app/plugins/__init__.py`
- [X] T009 Implement `POST /api/export/docx` in `backend/app/routers/media.py` using `python-docx`
- [X] T010 Upgrade `CanvasPanel.tsx` with Red/Green Diff view, Interactive Chart/Table view, Live URL iframe preview, Save to Workspace, and Export DOCX

## Phase 4: M4 Live 预览、规则在线编辑与插件模板市场
- [X] T011 Upgrade `RightRail.tsx` Context tab with clickable `AGENTS.md` edit, inline `+ New Skill` creation, and `Live Preview (localhost)` launcher
- [X] T012 Add 1-click MCP/Plugin Templates section in `frontend/src/components/PluginModal.tsx`

## Phase 5: Verification
- [X] T013 Add `backend/tests/test_003_advanced_workbench.py` and run `pytest` (all passing)
- [X] T014 Run `npm run build` (0 TypeScript errors) and verify live in browser preview
