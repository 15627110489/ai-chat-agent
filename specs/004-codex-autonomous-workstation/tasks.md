# Tasks: Codex Autonomous Workstation (004)

## Phase 1: M1 Automations Scheduler
- [X] T001 Add `automations` table in `backend/app/db.py`
- [X] T002 Implement `backend/app/services/automation_service.py` and `backend/app/routers/automations.py`
- [X] T003 Mount `automations.router` and background scheduler task in `backend/app/main.py`

## Phase 2: M2 & M3 FS Watcher, Thread Tools, Auto-Review
- [X] T004 Implement `SearchThreadsTool` & `HandoffThreadTool` in `backend/app/plugins/thread_tools.py` and register in `plugins/__init__.py`
- [X] T005 Add `WS /api/projects/{id}/watch` and `POST /api/projects/{id}/auto-review` in `backend/app/routers/projects.py`

## Phase 3: Frontend Workstation Upgrades
- [X] T006 Update `types/index.ts`, `api/client.ts`, `store/useAppStore.ts`, and create `components/AutomationsModal.tsx`
- [X] T007 Upgrade `TerminalDrawer.tsx` with multi-tab support & ANSI color rendering
- [X] T008 Upgrade `RightRail.tsx` with live `watchfiles` WS auto-refresh & AI Auto-Review button
- [X] T009 Add Pop-Out standalone window to `CanvasPanel.tsx` and `< >` back/forward history to `ChatView.tsx` + `App.tsx` + `Sidebar.tsx`

## Phase 4: Verification
- [X] T010 Add `backend/tests/test_004_workstation.py`, run `pytest` and `npm run build`, and verify live in browser preview
