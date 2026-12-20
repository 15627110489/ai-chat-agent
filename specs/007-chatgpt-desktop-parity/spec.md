# Spec 007: ChatGPT Desktop (`ChatGPT.exe` / `OpenAI.Codex 26.1215`) Parity — Phase 1

## Goal
Align the local multi-model Agent web app's UI, full-screen Settings center, Sidebar navigation, Composer/Message micro-interactions, and Canvas workflows with the local `ChatGPT.exe (26.1215)` benchmark audited in `docs/AGENT_VS_CHATGPT_DETAILED_AUDIT.md`, while preserving 100% of existing tests and security boundaries.

## Scope (Phase 1)
1. **Backend (`settings.py`, `chat_service.py`, `llm_router.py`, `hooks_service.py`, `schemas.py`)**:
   - Export full `sessions` and `messages` in `GET /api/export/workspace`.
   - Add `GET /api/storage/summary` and `POST /api/storage/cleanup`.
   - Add `GET/PUT /api/workspace/agents-md` (respecting `AI_CHAT_WORKSPACE_ROOT` env var for isolation).
   - Add `POST /api/workspace/run-python` using `CodeInterpreterTool`.
   - Always inject `[1][2]` web citation guidance when `web_search` is in `tool_keys`.
   - Forward `reasoning_effort` (`low`/`medium`/`high`, overridden to `high` when `think_longer` is true) into `stream_chat` and concise system prompt guidance (only when session has no explicit `system_prompt`).
   - Accept extended Hook lifecycle event names (`PreToolUse`, `PostToolUse`, `Stop`, `UserPromptSubmit`, `SessionStart`, `PreCompact`).
2. **Full-Screen Settings Center (`SettingsModal.tsx`)**:
   - Full-screen overlay with left navigation rail (`← Back to app`, live `Search settings` filter, 6 grouped headings matching `ChatGPT.exe 26.1215`: App, Coding, Integrations, Profile, Account, Data & Privacy).
   - Dedicated `Appearance` (Streamer Mode, UI font size, Accent colors), `Voice` (personal dictation word list), `Configuration`, `Git`, `Code Review`, `Hooks` (with `matcher` input + 6 events), `Personalization` (inline `AGENTS.md` editor), `Archived chats` (searchable list with Unarchive/Delete), `Device storage` (live byte breakdown + cleanup).
3. **Left Sidebar (`Sidebar.tsx`)**:
   - Top-left `Codex ⇄ ChatGPT` mode switcher dropdown.
   - Primary nav (`New chat`, `Automations`, `Plugins`, `More` popover menu, `Activity` filter toggle).
   - Session `...` menu: add `移出项目` when in a project, delete confirmation dialog, upward menu flip near bottom.
   - Project folder `...` menu (Rename, Color swatches, Delete) + Drag-and-drop sessions into project folders.
4. **Composer, MessageItem, CommandPalette, CanvasPanel, App**:
   - IME-safe Enter handling + `settings.enter_behavior` support.
   - Remove duplicate `image_gen` pill; add independent `deepResearchMode` pill.
   - Render `activePreset.description` and `starter_prompts` cards on empty chat screen; reset `activePresetId` on `New chat`.
   - Fix Turn Minimap Rail positioning when sidebar collapses.
   - Fix `run_python` semantic label & render generated `images`/`files` inline in message body; pass `filePath` and `projectId` on file links opening Canvas; keep latest assistant action bar visible; strip Markdown for speech synthesis.
   - Preserve `tool_calls` in Temporary Chat; sync Canvas edits back from `handleCanvasAskAI`.
   - Add keyboard navigation (`ArrowUp`/`ArrowDown`/`Enter`) and snippet `<mark>` highlighting in `CommandPalette.tsx`.
   - Upgrade `CanvasPanel.tsx` with real LCS line-by-line diff and Python `▶ Run` console with `Fix error`.
