# Implementation Plan: Codex Autonomous Workstation (004)

## Backend (`backend/app/`)
1. `db.py`: Add `automations` table (`id, name, prompt, project_id, provider_id, model, interval_minutes, enabled, last_run_at, last_session_id, last_status, created_at, updated_at`).
2. `services/automation_service.py` (NEW): CRUD helpers, `run_automation_now(automation_id)` (creates `[Auto]` session, executes full chat turn via `prepare_chat_turn` + `stream_chat_turn`, updates `last_run_at` / `last_session_id` / `last_status`), and background scheduler loop.
3. `routers/automations.py` (NEW): `GET/POST /api/automations`, `PUT/DELETE /api/automations/{id}`, `POST /api/automations/{id}/run`.
4. `plugins/thread_tools.py` (NEW): `SearchThreadsTool` (`search_threads`) & `HandoffThreadTool` (`handoff_thread`), registered in `plugins/__init__.py`.
5. `routers/projects.py`:
   - `WS /api/projects/{project_id}/watch`: Real-time filesystem watcher using `watchfiles.awatch`.
   - `POST /api/projects/{project_id}/auto-review`: Runs automated Git Diff review with configured LLM (with deterministic diff summary fallback).
6. `main.py`: Mount `automations.router` and start/cancel the background automation scheduler cleanly in `lifespan`.

## Frontend (`frontend/src/`)
1. `types/index.ts` & `api/client.ts`: Add `Automation` type and Automations + Auto-Review API methods.
2. `components/AutomationsModal.tsx` (NEW): Create, toggle, delete, run-now, and jump-to-session UI for background Automations.
3. `components/TerminalDrawer.tsx`: Upgrade to multi-tab terminal (`+` new tab, close tab, tab strip) + ANSI color span parser.
4. `components/RightRail.tsx`: Subscribe to `WS /api/projects/{id}/watch` for live auto-refresh of `Diff` & `Files`, and add **AI Auto-Review** button in `Diff` tab.
5. `components/CanvasPanel.tsx`: Add **Pop Out** standalone window launcher (`window.open`).
6. `components/Sidebar.tsx`, `components/ChatView.tsx`, `App.tsx`, `store/useAppStore.ts`: Wire `Automations` nav item + modal, and `<` / `>` session navigation history stack!
