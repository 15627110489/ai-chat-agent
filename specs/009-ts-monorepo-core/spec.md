# Feature Specification: Pure TypeScript Monorepo & Core Microkernel (Phase 0 + Phase 1)

**Feature Branch**: `009-ts-monorepo-core`

**Created**: 2027-01-01

**Status**: Draft

**Input**: User description: "重构当前项目为纯 TypeScript Monorepo + 微内核与垂直特性切片 + 单引擎架构，使用 Spec Kit 完成宪法更新、Phase 0（骨架/数据库/门禁）与 Phase 1（微内核核心链路/极薄前端聊天壳/现场日志）。"

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Clean Workspace Foundation & Automated Verification (Priority: P1)

A developer or automated contributor opens the refactored repository, installs dependencies, runs
the single verification command, and gets immediate confirmation that architectural boundaries,
type safety, persistent storage operations, and service health checks all pass.

**Why this priority**: Without a clean workspace, persistent core schema, and automated quality
gates, subsequent chat and feature-slice work cannot be verified safely or kept isolated.

**Independent Test**: Run the workspace verification command and frontend build on a fresh
checkout; confirm health check returns an OK status and in-memory database tests confirm
create/read/update/cascade-delete behavior.

**Acceptance Scenarios**:

1. **Given** the refactored workspace with dependencies installed, **When** the developer runs
   the verification command, **Then** static architecture checks, type checking, and automated
   tests all exit with zero errors.
2. **Given** a fresh database path or in-memory database, **When** the storage layer initializes,
   **Then** parent directories and required core tables are created automatically, foreign-key
   cascades remove child messages when a session is deleted, and write-ahead logging is enabled
   for file-backed storage.
3. **Given** the backend server starts in default or mock mode, **When** a client queries the
   health endpoint, **Then** it receives HTTP `200` with `{ ok: true, mode }`.

---

### User Story 2 - Streaming Multi-Channel Chat, Reasoning/Tool Visibility & Safe Interrupt (Priority: P1)

A user creates a conversation, sends messages, watches responses stream in real time with
collapsible reasoning and tool-execution cards, sees canvas update notices when generated, and
can stop generation mid-stream without losing already received content.

**Why this priority**: Real-time streaming chat with safe interruption is the core end-user
experience of the application.

**Independent Test**: Start the app in deterministic mock mode, create a session, send
`/mock-reasoning`, `/mock-tools`, `/mock-canvas`, and `/mock-error`, trigger a concurrent send
to confirm rejection, and stop an in-flight response to confirm partial output persists on reload.

**Acceptance Scenarios**:

1. **Given** an active session, **When** the user sends a prompt, **Then** the interface streams
   incremental reasoning, response text, tool call/result pairs, and optional canvas updates in
   real time, and persists the completed message with usage metadata.
2. **Given** a session with a default title (`新对话`), **When** the first turn completes,
   **Then** the session title automatically updates to a concise summary derived from the first
   user message without blocking the response stream.
3. **Given** a turn is already streaming in a session, **When** another send request arrives for
   the same session, **Then** the second request is rejected with a conflict status (`409`) and
   a structured error code without corrupting the active turn.
4. **Given** a turn is actively streaming, **When** the user clicks Stop or disconnects, **Then**
   streaming halts promptly and any non-empty content already received is saved to the session
   so it remains visible after refreshing.
5. **Given** a user submits empty text with no attachments and not regenerating, **When** the
   request reaches the server, **Then** it is rejected cleanly with a validation error code.

---

### User Story 3 - Non-Destructive Conversation Branching (Priority: P1)

A user edits an earlier prompt or regenerates an assistant reply without erasing previous
conversation history, switches between sibling branches using a `< 1/N >` control, and continues
chatting with full continuity from the selected branch.

**Why this priority**: Branching is a signature conversational workflow that protects prior
answers while letting users explore alternative prompts and outputs.

**Independent Test**: Send a turn, edit the user message to create branch 2, regenerate an
assistant reply to create sibling responses, toggle between branches via `< 1/2 >`, reload the
page, and send a follow-up to confirm the new branch history is preserved and continued.

**Acceptance Scenarios**:

1. **Given** a session with an existing user-assistant exchange, **When** the user edits the
   user message and resends, **Then** a new sibling user branch is created under the same parent
   and the original branch remains intact.
2. **Given** a session with an assistant reply, **When** the user triggers regenerate, **Then**
   a new sibling assistant message is created under the same user message and becomes the active
   leaf.
3. **Given** a message node has multiple siblings, **When** the user clicks the previous/next
   branch controls, **Then** the displayed conversation switches to that branch and updates the
   session's active leaf.
4. **Given** a user continues chatting after editing, regenerating, or switching branches,
   **When** the next turn starts, **Then** a fresh engine thread is initialized with the active
   branch's clean text history (excluding verbose reasoning logs).

---

### User Story 4 - Engine Readiness, Custom Endpoint Config & Personalization (Priority: P2)

A user opens Settings to verify local engine availability without exposing personal account
information, configures optional custom API endpoints safely with masked keys or environment
variable references, and sets personalization preferences (nickname, tone, custom instructions,
default sandbox and reasoning effort).

**Why this priority**: Users need transparent readiness feedback, safe credential handling, and
persistent response preferences across sessions.

**Independent Test**: Open Settings, trigger engine status check and confirm no email or account
ID is returned; create a provider with a secret key, verify read responses mask it, update the
provider with a blank key and verify the original key is preserved; save personalization values
and confirm they persist across reloads.

**Acceptance Scenarios**:

1. **Given** a user checks engine status, **When** the status endpoint responds, **Then** it
   returns availability, version, auth state, account/plan type, and available models, and never
   includes personal email or account IDs.
2. **Given** a provider is saved with a plaintext API key, **When** providers are listed, **Then**
   the returned `api_key` value is masked while `has_api_key` is `true`.
3. **Given** a provider has an existing stored API key, **When** the user updates the provider's
   name or URL with an empty or omitted `api_key`, **Then** the original stored key remains intact.
4. **Given** a provider stores an `env:VAR_NAME` key reference, **When** displayed or queried,
   **Then** the reference label is preserved without revealing the secret value from the environment.
5. **Given** the user sets nickname, tone, custom instructions, default sandbox mode, and default
   reasoning effort, **When** a new turn executes, **Then** static personalization context is
   prepended before dynamic per-turn toggles.

---

### User Story 5 - Attachments, Extensible Workbench Shell & Diagnostic Observability (Priority: P2)

A user attaches files or images to messages, opens a collapsible right-side workbench panel
ready for future feature slices (and live canvas patch preview), and developers can inspect
structured per-turn diagnostic logs captured from both server and browser during development.

**Why this priority**: Prepares clean extension points for Phase 2 slices while delivering
practical file upload and rapid debugging visibility in Phase 1.

**Independent Test**: Upload a text file and retrieve it via its download URL; verify invalid
traversal attempts are blocked; trigger `/mock-canvas` and inspect the workbench preview tab;
verify development log file records structured JSON entries with `turnId`.

**Acceptance Scenarios**:

1. **Given** a user uploads a text or image file, **When** the upload completes, **Then** the
   file is stored locally, metadata (including extracted preview text for text files) is saved,
   and the file can be fetched via its attachment URL.
2. **Given** a malicious path escape attempt targets the file endpoint, **When** the server
   evaluates the resolved file path, **Then** access is denied with `ERR_CORE_PATH_TRAVERSAL`.
3. **Given** the application runs in mock mode, **When** the user sends `/mock-canvas`, **Then**
   the right workbench container can open and display the streamed canvas artifact preview.
4. **Given** the server runs in development mode, **When** a turn completes, fails, or a client
   reports an unhandled error, **Then** a structured JSONL entry containing timestamp, source,
   level, `turnId` (when applicable), error code, and message is appended to the dev log.
5. **Given** future Phase 2 feature slices register panels, toolbar controls, or settings tabs,
   **When** the core shell renders, **Then** those slots appear cleanly without modifying core
   chat store state.

---

### Edge Cases

- What happens when a user switches branches in the sidebar/message tree while a turn is
  streaming? Branch switching is blocked or safely disabled while streaming to avoid conflicting
  active-leaf state.
- What happens when an upstream engine emits a failure event mid-stream (e.g., `/mock-error`)?
  Any partial output emitted prior to the error is persisted, the error event is surfaced cleanly
  to the user with its error code, and the session turn lock is released.
- What happens when the local server restarts with an existing database? Core schema setup is
  idempotent and existing sessions, message trees, providers, attachments, and settings remain
  intact.
- What happens when a provider is deleted while referenced by an existing session? The session
  remains readable and falls back gracefully rather than crashing.
- What happens when a custom provider uses an `env:MISSING_VAR` reference that is unset? The
  system reports an empty resolved secret safely without leaking other environment variables.
- What happens when a single file in `apps/server` or `apps/web` approaches the complexity
  ceiling? Code is split into focused modules so every source file remains well within the
  300-line limit.

## Requirements *(mandatory)*

### Functional Requirements

- **FR-001**: System MUST provide a clean monorepo workspace with shared contracts, backend
  server, and frontend web app, and remove legacy v1 source code on the refactor branch.
- **FR-002**: System MUST enforce automated static architecture checks (300-line file limit,
  engine import isolation, vertical slice import isolation, strict typing) via a single verify
  command.
- **FR-003**: System MUST initialize local persistent storage automatically on startup (creating
  missing directories and core tables idempotently) with foreign-key cascading enabled and
  in-memory support for automated tests.
- **FR-004**: System MUST expose a health endpoint returning `{ ok: true, mode }` where `mode`
  identifies active runtime mode (`codex` or `mock`).
- **FR-005**: System MUST route all AI turn executions through a single engine abstraction
  supporting both a real runtime engine adapter and a deterministic mock playback engine
  (`/mock-reasoning`, `/mock-tools`, `/mock-canvas`, `/mock-error`).
- **FR-006**: System MUST validate all API inputs, API outputs, and SSE event frames against
  shared runtime schemas.
- **FR-007**: System MUST model conversation messages as a non-destructive tree (`id`,
  `parent_id`, `active_leaf_id`) supporting 5 part channels: `text`, `reasoning`, `tool`,
  `canvas_patch`, and `attachment`.
- **FR-008**: System MUST support streaming chat responses over SSE with standardized events
  (`status`, `reasoning`, `delta`, `tool_call`, `tool_result`, `canvas_patch`, `done`, `error`).
- **FR-009**: System MUST enforce a single active turn per session, returning HTTP `409` with
  `ERR_CHAT_TURN_IN_PROGRESS` for concurrent turn requests.
- **FR-010**: System MUST support explicit turn abort and client disconnect handling that halts
  generation, persists any non-empty accumulated response parts, updates the active leaf, and
  always releases the turn lock.
- **FR-011**: System MUST align engine threads using Strategy A: reuse the stored thread ID on
  linear continuation, and start a fresh thread with filtered branch history (`user` and
  `assistant` text only, omitting `reasoning`) after edit-resend, regenerate, or branch switch.
- **FR-012**: System MUST run a priority-ordered context pipeline placing static system and
  personalization instructions before dynamic per-turn mode toggles.
- **FR-013**: System MUST emit an asynchronous, non-blocking post-turn event after completion
  that automatically updates default session titles (`新对话`) from the first user prompt.
- **FR-014**: System MUST provide provider CRUD endpoints supporting `env:VAR_NAME` resolution,
  masked secret responses, and non-destructive blank/omitted key updates.
- **FR-015**: System MUST provide an engine status endpoint that never returns personal email
  addresses or personal account IDs, and custom provider injection MUST never modify the user's
  global engine config file.
- **FR-016**: System MUST provide attachment upload and retrieval endpoints with path-boundary
  verification returning `ERR_CORE_PATH_TRAVERSAL` on escape attempts.
- **FR-017**: System MUST provide settings read/write endpoints for personalization preferences
  (nickname, tone, custom instructions, default sandbox mode, default reasoning effort).
- **FR-018**: System MUST bind the HTTP server to `127.0.0.1` by default and write structured
  JSONL diagnostic logs (with `turnId` and error code) in development mode, including a
  development-only client error ingestion endpoint.
- **FR-019**: Frontend core shell MUST keep its core store restricted strictly to current session
  ID, message tree / active leaf, and streaming reception state, and expose UI slot registries for
  input toolbar, workbench panel, and settings tabs.
- **FR-020**: Frontend core interactive controls (new session, session item, message bubble,
  reasoning toggle, tool card, branch switcher, chat input, send/stop buttons, sandbox and
  reasoning effort selectors, workbench tab, settings button) MUST expose stable `data-testid`
  attributes.

### Key Entities

- **Provider**: Custom or default engine endpoint configuration (name, type, base URL, masked or
  `env:`-referenced API key, model list, default/enabled flags, timestamps).
- **Session**: Conversation container (title, optional project/provider/model refs, system prompt,
  sandbox mode, reasoning effort, active leaf pointer, engine thread pointer, compacted summary,
  pin/archive flags, timestamps).
- **Message**: Node in a session's conversation tree (session reference, optional parent pointer,
  role, multi-channel `MessagePart[]`, provider/model/usage metadata, `turn_id`, timestamp).
- **Attachment**: Locally stored uploaded file (optional session/project refs, filename, MIME
  type, size, storage path, extracted preview text, image flag, timestamp).
- **Setting**: Key-value persisted user personalization preference.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: The single workspace verification command (static checks, type checking, and all
  automated unit/integration/security tests) passes with 0 errors.
- **SC-002**: The frontend production build completes with 0 errors and emits a deployable bundle.
- **SC-003**: 100% of source files under `apps/` and `packages/` obey the 300-line non-blank,
  non-comment limit and pass architecture import-boundary checks.
- **SC-004**: Security tests confirm 100% of provider read responses mask plaintext keys, blank
  updates preserve existing keys, status responses omit email/account IDs, and path-traversal
  attempts are rejected.
- **SC-005**: In deterministic mock mode, users can create a session, stream `/mock-reasoning`,
  `/mock-tools`, `/mock-canvas`, and `/mock-error`, abort mid-stream with partial content saved,
  and create/navigate sibling branches without losing history.
- **SC-006**: Concurrent send requests to the same active session deterministically return HTTP
  `409` and never leave the session locked after completion, abort, or error.
- **SC-007**: Development diagnostic logs capture structured JSONL entries with `turnId` for
  completed and failed turns.

## Assumptions

- This refactor targets a single-user local desktop environment on Windows (and POSIX-compatible
  Node.js 22+ hosts) listening on `127.0.0.1`.
- Phase 2 vertical slices (`memory`, `plugins`, `projects`, `canvas`, `rag`, `browser`,
  `automations`, `media`) and Playwright E2E harness are out of scope for this spec and will be
  developed as separate follow-up Spec Kit features plugging into the Phase 1 UI Slot and
  `ContextContributor` registries.
- Legacy Python v1 code is safely preserved in git tag `archive/python-v1` and branch `master`.
