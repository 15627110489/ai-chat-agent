# Implementation Plan: Pure TypeScript Monorepo & Core Microkernel (Phase 0 + Phase 1)

**Branch**: `009-ts-monorepo-core` | **Date**: 2027-01-01 | **Spec**: [spec.md](./spec.md)

## Summary

Refactor `ai-chat-agent` from the archived Python/FastAPI + React v1 (`archive/python-v1`) into a
zero-legacy pure TypeScript Monorepo (`packages/contracts`, `apps/server`, `apps/web`) using a
thin microkernel + vertical slice architecture backed by `@openai/codex-sdk` as the single AI
engine. Deliver Phase 0 (workspace bootstrap, Drizzle SQLite core schema, Fastify factory, ESLint
architecture gates) and Phase 1 (Codex/Mock engines, turn lock, context pipeline, post-turn bus,
tree-structured SSE chat, security-tested providers/status/attachments, `dev.jsonl` diagnostics,
and a thin React chat shell with UI Slot registries).

## Technical Context

**Language/Version**: TypeScript 5.8+ (`strict: true`), Node.js 24+ (engines `>=22.0.0`)

**Primary Dependencies**:
- `@app/contracts`: `zod` v3
- `@app/server`: `fastify` v5, `@fastify/cors`, `@fastify/multipart`, `better-sqlite3`,
  `drizzle-orm`, `@openai/codex-sdk`, `zod` v3, `tsx`
- `@app/web`: `react` 19/18+, `react-dom`, `lucide-react`, `react-markdown`, `remark-gfm`,
  `rehype-highlight`, `highlight.js`, `zustand`, `tailwindcss` v4 (`@tailwindcss/vite`), `vite`

**Storage**: Local SQLite (`apps/server/data/app.db`, `:memory:` in tests) with `WAL` and
`foreign_keys = ON`. Uploads stored under `apps/server/data/uploads/`. Dev logs at
`apps/server/data/logs/dev.jsonl`.

**Testing**: Vitest (unit, integration, and `*.security.test.ts` suites) + ESLint v9 flat config
(`max-lines: 300`, SDK isolation, slice isolation) + `tsc --noEmit` + Vite production build.

**Target Platform**: Windows 11 (PowerShell 5.1) and POSIX local desktop environments, bound to
`127.0.0.1` (`server: 8000`, `web: 5173`).

**Project Type**: Local-first full-stack TypeScript Monorepo (single user, no auth layer).

**Performance Goals**: Fast local startup, `<3s` static verification/test feedback in mock mode,
low-latency SSE streaming (`reasoningEffort: "low"` default), static-first prompt context ordering.

**Constraints**:
- Core Lock files (`AGENTS.md`, `eslint.config.mjs`, `packages/contracts/src/core/**`,
  `apps/server/src/core/db/schema.ts`, `apps/server/src/core/engine/types.ts`,
  `*.security.test.ts`) immutable without human approval.
- Max 300 non-blank, non-comment lines per source file.
- Zero `any`, zero `eslint-disable`, zero `@ts-ignore`, zero `as unknown as`.
- No hand-rolled Tool Loop; no mutation of `~/.codex/config.toml`; no email/account ID leaks.

**Scale/Scope**: Single-user local workbench; Phase 0 + Phase 1 core microkernel (~35 focused
source files + tests). Phase 2 feature slices deferred to subsequent specs.

## Constitution Check

*GATE: Passed pre-design and post-design against Constitution v2.0.0.*

| Principle | Pre-Design | Post-Design | Verification |
| :--- | :--- | :--- | :--- |
| **I. Single-Engine Anti-Corruption Boundary** | PASS | PASS | `@openai/codex-sdk` only inside `apps/server/src/core/engine/**` (ESLint rule) |
| **II. Microkernel & Vertical Slice Isolation** | PASS | PASS | `core/` vs `features/` layout, `max-lines: 300`, minimal `useChatCoreStore` |
| **III. Shared Zod Contracts, Tree & SSE** | PASS | PASS | All routes & SSE frames validated by `@app/contracts`; Strategy A thread alignment |
| **IV. Security, Privacy & Secret Hygiene** | PASS | PASS | `127.0.0.1`, masking, `env:VAR`, blank preserve, traversal guard, `*.security.test.ts` |
| **V. Quality Gates & Spec-Driven Delivery** | PASS | PASS | `pnpm verify`, `pnpm --filter @app/web build`, `dev.jsonl` `turnId` logs |

## Project Structure

### Documentation (this feature)

```text
specs/009-ts-monorepo-core/
├── spec.md              # Feature specification
├── plan.md              # This implementation plan
├── research.md          # Phase 0 technical decisions
├── data-model.md        # Phase 1 SQLite & domain model
├── quickstart.md        # End-to-end validation guide
├── checklists/
│   └── requirements.md  # Spec quality checklist
├── contracts/
│   └── api.md           # REST + SSE contract reference
└── tasks.md             # Actionable dependency-ordered tasks
```

### Source Code (repository root)

```text
packages/
└── contracts/
    ├── package.json
    ├── tsconfig.json
    └── src/
        ├── index.ts
        ├── core/                        # Core Lock (extracted verbatim from starter)
        │   ├── index.ts
        │   ├── errors.ts
        │   ├── message.ts
        │   ├── sse.ts
        │   ├── chat.ts
        │   └── contracts.test.ts
        └── features/
            └── .gitkeep

apps/
├── server/
│   ├── package.json
│   ├── tsconfig.json
│   └── src/
│       ├── index.ts                     # Process entrypoint (127.0.0.1:8000)
│       └── core/
│           ├── db/
│           │   ├── schema.ts            # Core Lock: Drizzle 5 core tables
│           │   ├── client.ts            # SQLite init (WAL, FK, DDL, :memory:)
│           │   └── client.test.ts
│           ├── http/
│           │   ├── errors.ts            # AppError + Fastify error handler
│           │   ├── devLogger.ts         # dev.jsonl writer + /api/dev/client-log
│           │   ├── server.ts            # buildServer() factory + /api/health
│           │   └── health.test.ts
│           ├── engine/
│           │   ├── types.ts             # Core Lock: AgentEngine interface
│           │   ├── codexMapper.ts       # Pure ThreadEvent -> SSEEvent mapper
│           │   ├── codexMapper.test.ts
│           │   ├── codexEngine.ts       # @openai/codex-sdk adapter
│           │   ├── mockEngine.ts        # Deterministic mock playback engine
│           │   └── turnLock.ts          # Per-session AbortController lock
│           ├── context/
│           │   ├── pipeline.ts          # Priority-ordered ContextContributor pipeline
│           │   └── pipeline.test.ts
│           ├── events/
│           │   └── turnBus.ts           # Async onTurnCompleted + auto-title listener
│           ├── services/
│           │   ├── messageTree.ts       # Branch path & filtered history helpers
│           │   ├── providersService.ts  # CRUD + env:VAR + masking
│           │   ├── settingsService.ts   # Personalization KV store
│           │   ├── attachmentsService.ts# Upload storage + traversal guard
│           │   ├── sessionsService.ts   # Session CRUD + branch leaf reset
│           │   └── chatService.ts       # SSE streaming + persist + abort handling
│           └── routes/
│               ├── providersRoutes.ts
│               ├── providers.security.test.ts  # Core Lock
│               ├── codexRoutes.ts
│               ├── settingsRoutes.ts
│               ├── attachmentsRoutes.ts
│               ├── attachments.security.test.ts# Core Lock
│               ├── sessionsRoutes.ts
│               ├── chatRoutes.ts
│               └── chat.test.ts
└── web/
    ├── package.json
    ├── tsconfig.json
    ├── vite.config.ts
    ├── index.html
    └── src/
        ├── main.tsx
        ├── index.css
        ├── App.tsx
        └── core/
            ├── api/
            │   ├── client.ts            # Typed REST wrappers
            │   ├── sseClient.ts         # Zod-validated SSE reader
            │   └── devErrorReporter.ts  # DEV window error -> /api/dev/client-log
            ├── store/
            │   ├── messageTree.ts       # Pure active path & sibling helpers
            │   ├── messageTree.test.ts
            │   └── useChatCoreStore.ts  # Minimal core Zustand store
            ├── slots/
            │   └── registry.ts          # input-toolbar / workbench-panel / settings-tab
            └── components/
                ├── Sidebar.tsx
                ├── MessageList.tsx
                ├── MessageBubble.tsx
                ├── ReasoningCard.tsx
                ├── ToolCard.tsx
                ├── ChatComposer.tsx
                ├── WorkbenchShell.tsx
                └── SettingsModal.tsx
```

**Structure Decision**: Adopted the exact starter Monorepo layout (`packages/contracts`,
`apps/server`, `apps/web`) so ESLint import rules, Core Lock boundaries, and future Phase 2
feature slices align cleanly with `AGENTS.md` and `docs/01_ARCHITECTURE.md`.

## Complexity Tracking

No constitution violations. All modules are decomposed to stay under 300 non-blank, non-comment
lines.
