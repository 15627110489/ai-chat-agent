# AI Chat Agent Constitution

## Core Principles

### I. Single-Engine Anti-Corruption Boundary
All AI agent execution MUST run through a single `AgentEngine` abstraction wrapping
`@openai/codex-sdk` rather than vendor-specific SDKs or dual-track LLM routers. Specifically:
- Only modules under `apps/server/src/core/engine/**` are permitted to import
  `@openai/codex-sdk` (enforced by ESLint `no-restricted-imports`).
- Business logic and routes MUST invoke the engine solely through the `AgentEngine` interface
  (`runTurn`, `checkStatus`).
- Application layers MUST NOT implement hand-rolled multi-turn Function Calling / Tool Loops;
  all AI-facing capabilities (files, shell, memory, canvas, search, scripts) MUST use the native
  Codex sandbox or standard MCP Servers.
Rationale: Isolates upstream SDK churn behind a minimal anti-corruption layer and eliminates
redundant orchestration complexity.

### II. Microkernel Architecture & Vertical Slice Isolation
The repository MUST maintain a thin microkernel (`core/`) and strictly isolated vertical feature
slices (`features/<name>/`), governed by Contract Lock rules:
- Core Lock files (`AGENTS.md`, `eslint.config.mjs`, `packages/contracts/src/core/**`,
  `apps/server/src/core/db/schema.ts`, `apps/server/src/core/engine/types.ts`, and all
  `*.security.test.ts`) MUST NOT be modified without explicit human approval and a prior change
  proposal.
- Vertical slices under `apps/server/src/features/**` and `apps/web/src/features/**` MUST NOT
  import internals from sibling slices; cross-slice collaboration MUST go through `core/`
  registries (`ContextContributor`, UI Slot Registry, `onTurnCompleted` event bus) or shared
  `@app/contracts`.
- `apps/web/src/core/store/` MUST store ONLY `currentSessionId`, the message tree with active
  leaf/branch state, and streaming reception state; feature state belongs inside feature slices.
- Source files under `apps/` and `packages/` MUST stay concise and MUST NOT exceed 300
  non-blank, non-comment lines (enforced by ESLint `max-lines`).
Rationale: Keeps core infrastructure stable while enabling independent, testable feature slices.

### III. Shared Zod Contracts, Tree-Structured Messages & Multiplexed SSE
All HTTP payloads, responses, and streaming frames MUST be validated at runtime against shared
Zod schemas exported from `@app/contracts`:
- Messages MUST be modeled as a tree (`id`, `parent_id`, `sessions.active_leaf_id`) using the
  5-channel `MessagePart[]` union (`text`, `reasoning`, `tool`, `canvas_patch`, `attachment`).
- Normal continuation on the active branch MUST reuse `codex_thread_id`; editing/resending,
  regenerating, or switching branches MUST start a new thread with filtered branch history
  (`user` text and `assistant` `text` parts only, dropping verbose `reasoning`).
- `POST /api/sessions/:id/chat` MUST enforce a per-session turn lock (returning HTTP `409` with
  `ERR_CHAT_TURN_IN_PROGRESS` on concurrent turns) and stream `text/event-stream` frames
  validated by `SSEEventSchema` (`status`, `reasoning`, `delta`, `tool_call`, `tool_result`,
  `canvas_patch`, `done`, `error`).
- On abort or client disconnect, any non-empty accumulated response parts MUST be persisted and
  `sessions.active_leaf_id` MUST be updated before releasing the turn lock.
Rationale: Eliminates frontend/backend contract drift, preserves non-destructive conversation
history, and guarantees resilient real-time streaming.

### IV. Security, Privacy & Secret Hygiene (NON-NEGOTIABLE)
Local-first security and privacy rules MUST be enforced and covered by immutable
`*.security.test.ts` suites:
- The HTTP server MUST bind to `127.0.0.1` by default.
- API keys MUST support `env:ENV_VAR_NAME` resolution at runtime, MUST always be masked (or
  returned as `env:VAR`) in read APIs, and MUST NOT be overwritten when an update sends an empty
  string or omits `api_key`.
- Custom model endpoints MUST be injected via Codex runtime options and subprocess environment
  variables (`CODEX_CUSTOM_API_KEY`); code MUST NEVER read or mutate `~/.codex/config.toml`.
- `GET /api/codex/status` MUST NEVER expose user email addresses or personal account IDs.
- File access APIs MUST normalize paths and enforce root-boundary checks, returning
  `ERR_CORE_PATH_TRAVERSAL` on any escape attempt.
- Feature errors MUST use domain-prefixed error codes (`ERR_CORE_*`, `ERR_CHAT_*`, `ERR_CODEX_*`,
  etc.) and pass through `turnId` in structured JSON logs.
Rationale: Protects credentials, user privacy, and the local filesystem in a single-user tool.

### V. Automated Quality Gates, Self-Debugging & Spec-Driven Delivery
Every change MUST follow Spec-Driven Development (`spec.md` → `plan.md` → `tasks.md` →
implementation) and pass automated verification before completion:
- Every code change MUST pass `pnpm verify` (ESLint architecture/line-limit checks →
  `tsc --noEmit` → Vitest unit/integration tests) with zero errors.
- Any frontend change MUST pass `pnpm --filter @app/web build` with zero TypeScript or bundler
  errors.
- Runtime diagnostics MUST write structured JSONL records containing `turnId` and error codes to
  `apps/server/data/logs/dev.jsonl` in development mode.
- Bug fixes MUST prefer TDD (reproduce with a failing test, apply the minimal patch, re-run
  `pnpm verify`). After 3 failed fix attempts on the same error, agents MUST halt and escalate
  with root-cause analysis rather than bypassing gates with `eslint-disable`, `@ts-ignore`,
  `any`, or `as unknown as`.
Rationale: Ensures high reliability, rapid fault isolation, and clean architectural hygiene.

## Technical Constraints & Stack

- **Runtime & Package Manager**: Node.js 22+, TypeScript 5+ (`strict: true`), pnpm workspace.
- **Shared Contracts (`packages/contracts`)**: Zod v3, TypeScript ESM (`NodeNext`).
- **Backend (`apps/server`)**: Fastify v5, `@fastify/cors`, `@fastify/multipart`,
  `better-sqlite3`, Drizzle ORM, `@openai/codex-sdk`, Vitest, `tsx`.
- **Frontend (`apps/web`)**: React 18+, TypeScript, Vite, Tailwind CSS v4, `lucide-react`,
  `react-markdown`, `remark-gfm`, `rehype-highlight`, `zustand`, Vitest.
- **Database**: Local SQLite (`apps/server/data/app.db`, `:memory:` in tests) with
  `PRAGMA journal_mode = WAL;` and `PRAGMA foreign_keys = ON;`.
- **Dev Proxy**: Frontend Vite dev server (`127.0.0.1:5173`) MUST proxy `/api` to
  `http://127.0.0.1:8000`.
- **Testability**: Key frontend interactive controls MUST carry stable `data-testid` attributes.

## Development Workflow & Quality Gates

- Execute work in phases: Phase 0 (Monorepo bootstrap, core DB, HTTP factory, quality gates) →
  Phase 1 (microkernel core loop, Codex/Mock engines, thin frontend shell, `dev.jsonl`) →
  Phase 2 (Playwright E2E + isolated vertical feature slices).
- Do not modify Core Lock files without explicit human confirmation.
- No change may be declared complete without executing `pnpm verify` (and
  `pnpm --filter @app/web build` for frontend edits) and reporting actual outputs.
- Keep diffs minimal and avoid reformatting unrelated files.

## Governance

This constitution supersedes ad-hoc practices across the repository and aligns with `AGENTS.md`.
Any amendment requires updating `.specify/memory/constitution.md` with a semantic version bump
(`MAJOR` for backward-incompatible principle removals or redefinitions, `MINOR` for new
principles or material expansions, `PATCH` for clarifications/wording fixes). All feature specs,
plans, tasks, and implementations MUST be verified for compliance before completion.

**Version**: 2.0.0 | **Ratified**: 2026-12-18 | **Last Amended**: 2027-01-01
