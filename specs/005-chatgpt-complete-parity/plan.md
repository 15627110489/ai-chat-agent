# Implementation Plan: Official ChatGPT Complete Parity (005)

## Backend
1. `routers/media.py`: Add `GET /api/media/library` returning all `is_image = 1` attachments with `session_id`, `session_title`, `url`, `filename`, `created_at`.
2. `routers/chat.py`: Add `GET /api/sessions/search?q=...` searching `sessions.title` and `messages.content` with contextual snippet extraction.
3. `schemas.py` & `services/chat_service.py`: Add `study_mode: bool = False`, `canvas_mode: bool = False`, `think_longer: bool = False` on `ChatRequest` and inject corresponding official ChatGPT behavioral prompts.

## Frontend
1. `types/index.ts` & `api/client.ts`: Add `LibraryItem`, `SearchHit`, `study_mode`/`canvas_mode`/`think_longer` on `ChatRequestPayload`, `listMediaLibrary()`, `searchSessions(q)`.
2. `components/LibraryView.tsx` (NEW): Official ChatGPT full-pane Library gallery with grid cards, lightbox modal, download, and jump-to-session.
3. `components/Sidebar.tsx`: Add `Search chats` + `Library` nav items and group `Recents` by `Today / Yesterday / Previous 7 Days / Earlier`.
4. `components/CommandPalette.tsx`: Debounced backend full-text search with highlighted message snippets.
5. `components/ChatView.tsx`: Full 7-item `+` menu + blue removable active-mode pills inside composer + pass `onBranchFromMessage`.
6. `components/MessageItem.tsx`: Inline clickable `[1]` citation pills, 👍/👎 feedback state, Speech settings voice/rate support, and per-message `Branch in new chat` button.
7. `components/CanvasPanel.tsx`: Selection-aware floating toolbar (`更精简`, `更详细`, `润色语气`, `修复选中代码`, custom selection prompt).
8. `App.tsx`: Wire `libraryViewOpen` full-pane view and `handleForkFromMessage(messageId)`.
