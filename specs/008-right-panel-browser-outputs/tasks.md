# Tasks: Spec 008 - Right Side Panel, Built-in Browser & In-Chat Outputs

- [X] T001 Create Spec 008 documents (`spec.md`, `tasks.md`) and update `.specify/feature.json`
- [X] T002 Implement `backend/app/routers/browser.py` (`GET /api/browser/fetch`) and register in `backend/app/main.py`
- [X] T003 Add `CitationSource`, `RightPanelTab`, `BrowserPageData` types, `api.fetchBrowserPage`, and multi-tab actions in `useAppStore.ts`
- [X] T004 Create `frontend/src/components/BrowserPanel.tsx` with Live/Reader modes, responsive presets, and Annotate bar
- [X] T005 Upgrade `CanvasPanel.tsx`, `SourcesDrawer.tsx`, and `RightRail.tsx` into the unified multi-tab right side panel
- [X] T006 Sync `MessageItem.tsx`, `ChatView.tsx`, and `App.tsx` for built-in browser links, inline output cards, top-bar Globe button, and `canvas_mode`
- [X] T007 Add `backend/tests/test_008_browser_and_outputs.py`, run `pytest -v`, `npm run build`, restart backend daemon, and smoke-check live endpoint
