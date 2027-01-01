# Technical Research: Pure TypeScript Monorepo Core

## Decision 1: HTTP Server — Fastify v5
- **Decision**: Use Fastify v5 with `@fastify/cors` and `@fastify/multipart`.
- **Rationale**: Fastify provides first-class TypeScript typing, native `reply.hijack()` /
  `reply.raw` control for SSE streaming, lightweight `app.inject()` for deterministic integration
  and security tests without binding OS ports, and matches the recommendation in
  `docs/phases/phase-0-bootstrap.md`.
- **Alternatives considered**: Hono (good lightweight option, but Fastify's `inject()` and plugin
  encapsulation fit Node.js 22+ local server + multipart uploads cleanly).

## Decision 2: Database Layer — `better-sqlite3` + Drizzle ORM
- **Decision**: Use `better-sqlite3` paired with `drizzle-orm/better-sqlite3` and idempotent SQL
  DDL executed inside `createDb(dbPath)` on startup.
- **Rationale**: Synchronous SQLite calls simplify transactional writes (e.g., atomic default
  provider switching, turn-end persistence inside `finally` blocks) and support fast `:memory:`
  isolation per test file.
- **Alternatives considered**: `node:sqlite` (still experimental across Node 22/24 minor versions)
  and `sql.js` (slower WASM layer with no native WAL file locking).

## Decision 3: Module Resolution — Dual ESM Strategy
- **Decision**: `packages/contracts` and `apps/server` use `"module": "NodeNext"` /
  `"moduleResolution": "NodeNext"` (extending `tsconfig.base.json`), while `apps/web` uses
  `"module": "ESNext"` / `"moduleResolution": "Bundler"` for Vite.
- **Rationale**: Matches `packages/contracts/src/core/*.ts` which already uses `.js` relative
  extension specifiers required by NodeNext ESM, and lets Vite resolve `.tsx`, CSS, and workspace
  TypeScript entrypoints smoothly.
- **Alternatives considered**: Building `packages/contracts` to `dist/` before running `server` or
  `web` (adds extra watch-build friction; direct TS entrypoint works cleanly with `tsx` and Vite).

## Decision 4: Frontend Styling & Core State — Tailwind CSS v4 + Zustand
- **Decision**: Use Tailwind CSS v4 via `@tailwindcss/vite` (no CommonJS `tailwind.config.js` or
  `postcss.config.js`) and `zustand` for the minimal `useChatCoreStore`.
- **Rationale**: Eliminates CommonJS config clutter under an ESM root package and keeps
  `useChatCoreStore.ts` well under 120 lines while remaining easy to subscribe to selectively.
- **Alternatives considered**: Tailwind v3 with PostCSS config (extra config files); React Context
  (more boilerplate and broader re-renders during SSE token streaming).

## Decision 5: `@openai/codex-sdk` Anti-Corruption & Custom Endpoint Handling
- **Decision**: Isolate `@openai/codex-sdk` strictly inside `apps/server/src/core/engine/`
  (`codexEngine.ts` + pure `codexMapper.ts`). Inspect the installed SDK's `.d.ts` files right
  after `pnpm install` before finalizing `codexEngine.ts` method calls.
- **Rationale**: Guarantees accurate alignment with `@openai/codex-sdk` v0.180.0 types and keeps
  all event mapping unit-testable without spawning real Codex subprocesses.
- **Alternatives considered**: Hand-rolling JSON-RPC over stdio (loses official SDK maintenance
  and violates the single-engine SDK design in `AGENTS.md`).
