---

description: "Actionable, dependency-ordered task list for Multi-Model Chat Agent MVP (V1)"
---

# Tasks: Multi-Model Chat Agent MVP (V1)

**Input**: Design documents from `specs/001-multi-model-chat-mvp/`
**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/api.md`, `quickstart.md`

**Tests**: Included per Constitution Quality Gates (`pytest` for backend with LiteLLM mocked; `npm run build` for frontend).

**Organization**: Tasks are grouped by user story (`US1`–`US4`) so each story is independently implementable and testable.

## Format: `[ID] [P?] [Story] Description`

- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: User story label (`[US1]`, `[US2]`, `[US3]`, `[US4]`)
- Exact file paths included in every task

---

## Phase 1: Setup (Shared Infrastructure)

**Purpose**: Initialize backend Python project, frontend Vite + React + TypeScript + Tailwind project, and repository `.gitignore`.

- [X] T001 Create backend directory layout and dependency manifest (`fastapi`, `uvicorn[standard]`, `aiosqlite`, `litellm`, `pydantic`, `httpx`, `pytest`, `pytest-asyncio`) in `backend/requirements.txt` and package markers `backend/app/__init__.py`, `backend/app/routers/__init__.py`, `backend/app/services/__init__.py`
- [X] T002 [P] Reserve V2 plugin adapter layer interface (`ToolAdapter` abstract base class) in `backend/app/plugins/__init__.py`
- [X] T003 [P] Initialize frontend Vite + React 18 + TypeScript + Tailwind CSS project files in `frontend/package.json`, `frontend/tsconfig.json`, `frontend/tsconfig.node.json`, `frontend/vite.config.ts` (proxying `/api` to `http://127.0.0.1:8000`), `frontend/tailwind.config.js`, `frontend/postcss.config.js`, `frontend/index.html`, `frontend/src/index.css`, and `frontend/src/main.tsx`
- [X] T004 [P] Add root `.gitignore` excluding `backend/data/`, `__pycache__/`, `.pytest_cache/`, `frontend/node_modules/`, `frontend/dist/`, and `.env` in `.gitignore`

---

## Phase 2: Foundational (Blocking Prerequisites)

**Purpose**: Core SQLite schema, Pydantic schemas, FastAPI entrypoint, pytest fixtures, and frontend shared API/types foundation.

**⚠️ CRITICAL**: No user story implementation begins until this phase is complete.

- [X] T005 Implement SQLite async connection helper and auto-creation of `backend/data/` plus `providers`, `presets`, `sessions`, and `messages` tables with indexes and `PRAGMA foreign_keys = ON` per `data-model.md` (`Provider.*`, `Preset.*`, `Session.*`, `Message.*`) in `backend/app/db.py`
- [X] T006 Implement Pydantic v2 schemas and `mask_api_key` helper enforcing field constraints from `data-model.md` (`Provider.name`, `Provider.provider_type`, `Provider.base_url`, `Provider.api_key`, `Provider.models_json`, `Provider.supports_tools`, `Provider.is_enabled`, `Preset.name`, `Preset.description`, `Preset.system_prompt`, `Preset.default_temperature`, `Session.title`, `Session.temperature`, `Message.role`) in `backend/app/schemas.py`
- [X] T007 [P] Create FastAPI application skeleton with CORS, lifespan DB initialization, and `GET /api/health` endpoint in `backend/app/main.py`
- [X] T008 [P] Create pytest async fixtures using isolated temporary SQLite database and `httpx.AsyncClient` (`ASGITransport`) in `backend/tests/conftest.py`
- [X] T009 [P] Define shared TypeScript domain interfaces (`Provider`, `Preset`, `SessionSummary`, `SessionDetail`, `Message`, `SSEEvent`) matching `contracts/api.md` in `frontend/src/types/index.ts`
- [X] T010 [P] Implement base REST client helpers and native `fetch` + `ReadableStream` + `AbortController` SSE stream parser in `frontend/src/api/client.ts`

**Checkpoint**: Foundation ready — user stories can now be implemented cleanly.

---

## Phase 3: User Story 1 - Multi-Provider Model Configuration & Connectivity Testing (Priority: P1) 🎯 MVP

**Goal**: Users can CRUD LLM providers with masked API keys, blank-key preservation on update, `env:VAR` resolution, quick-start vendor templates, and connectivity testing with latency reporting.

**Independent Test**: Create/list/update/delete providers via `/api/providers` and `ProviderModal.tsx`; verify API key masking, blank-key update preservation, `env:` resolution, and connectivity test latency/error reporting.

### Implementation for User Story 1

- [X] T011 [US1] Implement LiteLLM model-name mapper (`openai_compatible` → `openai/`, `ollama` → `ollama/` with default `http://localhost:11434`, plus `openai`/`anthropic`/`gemini`), `env:VAR` credential resolver, `stream_chat()`, and `test_provider_connection()` returning latency in ms in `backend/app/services/llm_router.py`
- [X] T012 [US1] Implement `GET/POST /api/providers`, `PUT/DELETE /api/providers/{id}` (preserving stored `Provider.api_key` when omitted or empty per `data-model.md` and masking all reads), and `POST /api/providers/{id}/test` in `backend/app/routers/providers.py` and mount in `backend/app/main.py`
- [X] T013 [P] [US1] Write unit and integration tests covering provider CRUD, key masking, blank-key update preservation, `env:VAR` resolution, missing env var error, and mocked LiteLLM connectivity test in `backend/tests/test_providers.py`
- [X] T014 [P] [US1] Implement `ProviderModal` UI with quick-start templates (OpenAI, Anthropic, Gemini, DeepSeek, Ollama, Custom Compatible), model tag editor, enable/tool-support toggles, masked key input, and Test Connection button showing latency/errors in `frontend/src/components/ProviderModal.tsx`

**Checkpoint**: User Story 1 is independently functional and verifiable via `pytest backend/tests/test_providers.py` and ProviderModal UI.

---

## Phase 4: User Story 2 - Streaming Multi-Session Chat with Thinking Chain & Markdown (Priority: P1)

**Goal**: Users can create, list, switch, rename, and delete sessions; switch models mid-conversation via a grouped selector; and receive real-time SSE responses with collapsible reasoning panels and Markdown/GFM/syntax-highlighted code blocks with copy buttons.

**Independent Test**: Create a session, select a model, stream a mocked reasoning + Markdown reply, verify session auto-titling (first 20 chars), persistence on reload, and sidebar session management.

### Implementation for User Story 2

- [X] T015 [US2] Implement conversation context assembly (system prompt + history), auto-titling (`Session.title` from first user message up to 20 chars per `data-model.md`), SSE streaming (`reasoning`, `delta`, `done`, `error`), and message persistence in `backend/app/services/chat_service.py`
- [X] T016 [US2] Implement `GET/POST /api/sessions`, `GET/PATCH/DELETE /api/sessions/{id}`, and `POST /api/sessions/{id}/chat` SSE endpoint in `backend/app/routers/chat.py` and mount in `backend/app/main.py`
- [X] T017 [P] [US2] Write integration tests for session CRUD, auto-titling, SSE event ordering (`reasoning` → `delta` → `done`), reasoning/content persistence, and missing-provider validation in `backend/tests/test_chat.py`
- [X] T018 [P] [US2] Implement `Sidebar` component for session list, new session button, inline rename, delete confirmation, and quick access to Provider/Preset modals in `frontend/src/components/Sidebar.tsx`
- [X] T019 [P] [US2] Implement `ModelSelector` component grouping enabled models by Provider with empty-state prompt linking to `ProviderModal` in `frontend/src/components/ModelSelector.tsx`
- [X] T020 [US2] Implement `MessageItem` component with `react-markdown` + `remark-gfm` + `rehype-highlight`, fenced code block one-click copy button, and live collapsible reasoning chain panel in `frontend/src/components/MessageItem.tsx`
- [X] T021 [US2] Implement `ChatView` workspace (header with `ModelSelector`, scrollable message thread, composer with Enter-to-send / Shift+Enter newline, streaming state) in `frontend/src/components/ChatView.tsx`
- [X] T022 [US2] Wire `Sidebar`, `ChatView`, `ProviderModal`, and session/provider state management in `frontend/src/App.tsx`

**Checkpoint**: User Stories 1 & 2 deliver a full end-to-end streaming multi-model chat MVP.

---

## Phase 5: User Story 3 - Stop Generation, Regenerate & Edit-and-Resend (Priority: P2)

**Goal**: Users can stop streaming generation mid-reply (preserving partial content/reasoning), regenerate any assistant response, and edit any earlier user message to truncate and resend.

**Independent Test**: Abort an active stream and confirm partial content persists; click Regenerate on an assistant message; edit an earlier user message and confirm trailing turns are replaced.

### Implementation for User Story 3

- [X] T023 [US3] Add `truncate_from_message_id` history deletion (`rowid >= target.rowid`) and `asyncio.CancelledError` / disconnect partial-persistence handling in `backend/app/services/chat_service.py`
- [X] T024 [P] [US3] Add backend tests covering edit-and-resend truncation, assistant regenerate truncation, and stream abort partial persistence in `backend/tests/test_chat.py`
- [X] T025 [US3] Add inline edit-and-resend controls for user messages and regenerate action for assistant messages in `frontend/src/components/MessageItem.tsx`
- [X] T026 [US3] Wire Stop Generation (`AbortController`), Regenerate, and Edit-and-Resend streaming flows into `frontend/src/components/ChatView.tsx`

**Checkpoint**: User Story 3 works seamlessly with full DB-UI consistency on reload.

---

## Phase 6: User Story 4 - Reusable Role Presets & Session Parameter Control (Priority: P2)

**Goal**: Users can CRUD reusable role presets (system prompt + default temperature), apply presets to sessions, and adjust per-session system prompt or temperature without mutating saved presets.

**Independent Test**: Create/edit/delete presets via `/api/presets` and `PresetModal.tsx`, apply a preset to an active session, override session temperature/system prompt, and confirm persistence.

### Implementation for User Story 4

- [X] T027 [US4] Implement `GET/POST /api/presets` and `PUT/DELETE /api/presets/{id}` validating `Preset.name`, `Preset.description`, `Preset.system_prompt`, and `Preset.default_temperature` per `data-model.md` in `backend/app/routers/presets.py` and mount in `backend/app/main.py`
- [X] T028 [P] [US4] Write integration tests for preset CRUD and temperature validation boundaries in `backend/tests/test_presets.py`
- [X] T029 [P] [US4] Implement `PresetModal` component for listing, creating, editing, deleting, and applying role presets in `frontend/src/components/PresetModal.tsx`
- [X] T030 [US4] Add session parameter popover/drawer (quick preset selector, editable `system_prompt`, and `temperature` slider `0.0–2.0`) in `frontend/src/components/ChatView.tsx` and connect `PresetModal` in `frontend/src/App.tsx`

**Checkpoint**: All 4 user stories are complete and independently verified.

---

## Phase 7: Polish & Cross-Cutting Concerns

**Purpose**: Windows one-click launch script, documentation, full automated verification, and live API smoke test.

- [X] T031 [P] Create Windows PowerShell one-click launcher (`FastAPI :8000` + `Vite :5173`) in `start.ps1`
- [X] T032 [P] Write project `README.md` with architecture summary, setup steps, `start.ps1` usage, and V1/V2 roadmap in `README.md`
- [X] T033 Install backend & frontend dependencies, run full `pytest -v` in `backend/` and `npm run build` in `frontend/`, ensuring zero errors
- [X] T034 Run live backend end-to-end smoke test per `quickstart.md` (create Provider → verify key masking → blank-key update preserve → create Preset → create Session → cleanup test data)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Phase 1 (Setup)** → **Phase 2 (Foundational)** → **Phase 3 (US1)** → **Phase 4 (US2)** → **Phase 5 (US3)** & **Phase 6 (US4)** → **Phase 7 (Polish)**
- US3 and US4 can be worked on in parallel once US2 is complete; backend and frontend tasks marked `[P]` within each phase can run in parallel.

### Parallel Opportunities

- Phase 1: `T002`, `T003`, `T004` in parallel after `T001`
- Phase 2: `T007`, `T008`, `T009`, `T010` in parallel alongside `T005`–`T006`
- Phase 3 (US1): `T013` and `T014` in parallel after `T012`
- Phase 4 (US2): `T017`, `T018`, `T019` in parallel
- Phase 6 (US4): `T028` and `T029` in parallel
- Phase 7: `T031` and `T032` in parallel

### Implementation Strategy

1. **MVP Core**: Complete Phases 1–4 (Setup + Foundation + US1 + US2) to establish end-to-end multi-model streaming chat.
2. **Iterative Refinement**: Complete Phase 5 (US3: Stop / Regenerate / Edit-Resend) and Phase 6 (US4: Role Presets & Session Params).
3. **Final Verification**: Complete Phase 7 (`start.ps1`, `README.md`, `pytest`, `npm run build`, live smoke test).
