# Tasks: Pure TypeScript Monorepo & Core Microkernel (Phase 0 + Phase 1)

**Input**: Design documents from `specs/009-ts-monorepo-core/`

**Prerequisites**: `plan.md`, `spec.md`, `research.md`, `data-model.md`, `contracts/api.md`, `quickstart.md`

**Organization**: Organized by Phase 0 Setup/Foundational tasks, then Phase 1 User Stories (US1–US5), then Polish & Verification.

## Format: `[ID] [P?] [Story] Description`
- **[P]**: Can run in parallel (different files, no dependencies)
- **[Story]**: Maps to user stories in `specs/009-ts-monorepo-core/spec.md`

---

## Phase 1: Setup (Phase 0 — Monorepo Skeleton)

- [X] T001 Tag `archive/python-v1`, branch `009-ts-monorepo-core`, remove legacy code, extract starter zip, and update `.gitignore`
- [X] T002 [P] Configure root `package.json` (`pnpm.onlyBuiltDependencies` if needed) and create `apps/server/package.json` and `apps/server/tsconfig.json`
- [X] T003 [P] Create `apps/web/package.json`, `apps/web/tsconfig.json`, and `apps/web/vite.config.ts` (proxy `/api` → `http://127.0.0.1:8000`)
- [X] T004 Install workspace dependencies (`pnpm install`), verify `better-sqlite3` loads cleanly on Node 24, and inspect `@openai/codex-sdk` `.d.ts` files

---

## Phase 2: Foundational (Phase 0 — Core DB, HTTP Factory & Quality Gates)

- [X] T005 [P] Create Core Lock Drizzle schema in `apps/server/src/core/db/schema.ts` defining `providers`, `sessions`, `messages`, `attachments`, and `settings` per `data-model.md` (`providers.id`, `providers.name`, `providers.provider_type`, `providers.api_key`, `providers.is_default`, `sessions.id`, `sessions.title`, `sessions.sandbox_mode`, `sessions.reasoning_effort`, `sessions.active_leaf_id`, `sessions.codex_thread_id`, `messages.session_id`, `messages.parent_id`, `messages.role`, `messages.parts_json`, `attachments.size_bytes`, `attachments.storage_path`, `settings.key`)
- [X] T006 [P] Create Core Lock engine interface in `apps/server/src/core/engine/types.ts` (`EngineMcpServerConfig`, `TurnInput`, `AgentEngine`)
- [X] T007 [P] Create `apps/server/src/core/http/errors.ts` (`AppError` + Fastify Zod/error handler returning `ApiErrorSchema`)
- [X] T008 [P] Create `apps/server/src/core/http/devLogger.ts` (structured JSONL writer for `apps/server/data/logs/dev.jsonl` and dev-only `POST /api/dev/client-log`)
- [X] T009 Implement SQLite client in `apps/server/src/core/db/client.ts` (`WAL`, `foreign_keys = ON`, idempotent DDL, `:memory:` support)
- [X] T010 Create minimal frontend bootstrap files `apps/web/index.html`, `apps/web/src/main.tsx`, `apps/web/src/index.css`, and `apps/web/src/App.tsx`
- [X] T011 [P] Create contract unit tests in `packages/contracts/src/core/contracts.test.ts`
- [X] T012 [P] Create database CRUD and cascade-delete unit tests in `apps/server/src/core/db/client.test.ts`
- [X] T013 [P] Create health endpoint test in `apps/server/src/core/http/health.test.ts`
- [X] T014 Create `apps/server/src/core/http/server.ts` (`buildServer()` factory with CORS, multipart, error handler, `GET /api/health`) and `apps/server/src/index.ts` (binding `127.0.0.1:8000`)

**Checkpoint (Phase 0 Gate)**: `pnpm verify` and `pnpm --filter @app/web build` must pass before Phase 1 stories.

---

## Phase 3: User Story 1 & 2 — Engine Layer, Context Pipeline, Post-Turn Bus & Streaming Chat (Priority: P1) 🎯 MVP

- [X] T015 [P] [US2] Implement `apps/server/src/core/engine/codexMapper.ts` (pure `ThreadEvent` → `SSEEvent` mapper) and unit tests in `apps/server/src/core/engine/codexMapper.test.ts`
- [X] T016 [P] [US2] Implement `apps/server/src/core/engine/codexEngine.ts` (`CodexSdkEngine` using `@openai/codex-sdk`, runtime custom endpoint env injection without touching `~/.codex/config.toml`, privacy-safe `checkStatus()`)
- [X] T017 [P] [US2] Implement `apps/server/src/core/engine/mockEngine.ts` (`MockAgentEngine` supporting `/mock-reasoning`, `/mock-tools`, `/mock-canvas`, `/mock-error`, and abortable default stream)
- [X] T018 [P] [US2] Implement `apps/server/src/core/engine/turnLock.ts` (`TurnLockManager` enforcing single active turn per session with `409 ERR_CHAT_TURN_IN_PROGRESS`)
- [X] T019 [P] [US2] Implement `apps/server/src/core/context/pipeline.ts` (priority-ordered `ContextContributor` pipeline) and `apps/server/src/core/context/pipeline.test.ts`
- [X] T020 [P] [US2] Implement `apps/server/src/core/events/turnBus.ts` (async non-blocking `onTurnCompleted` bus with first-turn auto-title listener)

---

## Phase 4: User Story 3 — Message Tree, Sessions & Streaming Chat/Abort Routes (Priority: P1)

- [X] T021 [P] [US3] Implement pure branch path and filtered history helpers in `apps/server/src/core/services/messageTree.ts`
- [X] T022 [US3] Implement `apps/server/src/core/services/sessionsService.ts` and `apps/server/src/core/routes/sessionsRoutes.ts` (CRUD, cascade delete, resetting `sessions.codex_thread_id` on `sessions.active_leaf_id` switch per `data-model.md`)
- [X] T023 [US2] Implement `apps/server/src/core/services/chatService.ts` and `apps/server/src/core/routes/chatRoutes.ts` (`POST /api/sessions/:id/chat` SSE with Strategy A thread alignment, partial persist on abort/error, and `POST /api/sessions/:id/abort`)
- [X] T024 [US3] Wire chat integration tests in `apps/server/src/core/routes/chat.test.ts` (mock commands, `409` lock, abort partial persist, edit-resend branch, regenerate branch, auto-title)

---

## Phase 5: User Story 4 & 5 — Providers Security, Codex Status, Settings & Attachments (Priority: P2)

- [X] T025 [P] [US4] Implement `apps/server/src/core/services/providersService.ts` and `apps/server/src/core/routes/providersRoutes.ts` (`env:VAR` resolution, masking, blank-update preservation for `providers.api_key`, atomic `providers.is_default` switch per `data-model.md`)
- [X] T026 [P] [US4] Implement `apps/server/src/core/routes/codexRoutes.ts` (`GET /api/codex/status`, privacy-safe response validated by `CodexStatusSchema`)
- [X] T027 [P] [US4] Implement `apps/server/src/core/services/settingsService.ts` and `apps/server/src/core/routes/settingsRoutes.ts` (`GET/PUT /api/settings` for `settings.key = 'personalization'` per `data-model.md`)
- [X] T028 [P] [US5] Implement `apps/server/src/core/services/attachmentsService.ts` and `apps/server/src/core/routes/attachmentsRoutes.ts` (upload, text extraction, path traversal guard returning `ERR_CORE_PATH_TRAVERSAL` for `attachments.storage_path` per `data-model.md`)
- [X] T029 [P] [US4] Write Core Lock security test suite `apps/server/src/core/routes/providers.security.test.ts` (masking, `env:VAR`, blank preserve, status privacy)
- [X] T030 [P] [US5] Write Core Lock security test suite `apps/server/src/core/routes/attachments.security.test.ts` (upload, retrieval, path traversal guard)
- [X] T031 [US1] Register all core services, routes, context contributors, and auto-title listener in `apps/server/src/core/http/server.ts`

---

## Phase 6: Frontend Thin Chat Shell (`apps/web/src/core/`)

- [X] T032 [P] [US3] Implement pure frontend tree helpers in `apps/web/src/core/store/messageTree.ts` and unit tests in `apps/web/src/core/store/messageTree.test.ts`
- [X] T033 [P] [US2] Implement minimal core Zustand store in `apps/web/src/core/store/useChatCoreStore.ts` (only `currentSessionId`, `messages`, `activeLeafId`, `streaming`)
- [X] T034 [P] [US2] Implement REST client `apps/web/src/core/api/client.ts`, Zod-validated SSE reader `apps/web/src/core/api/sseClient.ts`, and dev error reporter `apps/web/src/core/api/devErrorReporter.ts`
- [X] T035 [P] [US5] Implement UI Slot registry in `apps/web/src/core/slots/registry.ts` (`input-toolbar`, `workbench-panel`, `settings-tab`)
- [X] T036 [P] [US2] Create `apps/web/src/core/components/ReasoningCard.tsx` and `apps/web/src/core/components/ToolCard.tsx` with stable `data-testid` attributes
- [X] T037 [P] [US3] Create `apps/web/src/core/components/MessageBubble.tsx` and `apps/web/src/core/components/MessageList.tsx` (Markdown + GFM + highlight + copy button + `< 1/N >` branch switcher + edit/resend + regenerate)
- [X] T038 [P] [US2] Create `apps/web/src/core/components/Sidebar.tsx` (new, switch, pin, rename, delete, settings)
- [X] T039 [P] [US5] Create `apps/web/src/core/components/ChatComposer.tsx` (textarea, send/stop toggle, sandbox/reasoning selects, attachments, mode pills, `input-toolbar` slot)
- [X] T040 [P] [US5] Create `apps/web/src/core/components/WorkbenchShell.tsx` (right collapsible panel, canvas patch preview, `workbench-panel` slot)
- [X] T041 [P] [US4] Create `apps/web/src/core/components/SettingsModal.tsx` (Codex status, custom endpoints CRUD with masked keys, personalization, `settings-tab` slot)
- [X] T042 [US2] Compose thin chat shell in `apps/web/src/App.tsx` and theme styling in `apps/web/src/index.css`

---

## Phase 7: Polish & Full Verification

- [X] T043 [P] Update `README.md` and create new `start.ps1` for pure TS Monorepo (`pnpm dev`, `MOCK_ENGINE=1 pnpm dev`, `pnpm verify`)
- [X] T044 Run `pnpm verify` and `pnpm --filter @app/web build` to confirm 0 errors across lint, typecheck, tests, and bundle
- [X] T045 Run automated live smoke verification against `MOCK_ENGINE=1` server on temporary port verifying health, status, SSE `/mock-reasoning`, `/mock-tools`, branching, and `dev.jsonl` output; clean up temp server and temp DB
