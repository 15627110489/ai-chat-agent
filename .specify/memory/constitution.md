<!--
Sync Impact Report:
- Version change: template → 1.0.0 (Initial ratification from AGENTS.md & docs/DEVELOPMENT_PLAN.md)
- Modified principles:
  - [PRINCIPLE_1_NAME] → I. Model-Agnostic Routing via LiteLLM
  - [PRINCIPLE_2_NAME] → II. Security & Secret Hygiene (NON-NEGOTIABLE)
  - [PRINCIPLE_3_NAME] → III. Unified SSE Streaming Protocol
  - [PRINCIPLE_4_NAME] → IV. Clean Layering & Plugin Extensibility
  - [PRINCIPLE_5_NAME] → V. Local-First Simplicity & Spec-Driven Verification
- Added sections: Technical Constraints & Stack, Development Workflow & Quality Gates
- Removed sections: None
- Follow-up TODOs: None
-->

# AI Chat Agent Constitution

## Core Principles

### I. Model-Agnostic Routing via LiteLLM
All LLM invocations MUST be routed through a unified LiteLLM abstraction rather than hardcoding
vendor-specific SDKs. Specifically:
- When `provider_type == "openai_compatible"`, the model identifier passed to LiteLLM MUST be
  prefixed with `openai/` (e.g. `openai/deepseek-chat`), accompanied by `api_base` and `api_key`.
- When `provider_type == "ollama"`, the model identifier MUST be prefixed with `ollama/`, with
  `api_base` defaulting to `http://localhost:11434`.
- Official providers (`openai`, `anthropic`, `gemini`) MUST map cleanly to LiteLLM conventions.
Rationale: Decouples the application from any single LLM vendor and enables 100+ cloud, proxy,
and local models with a single code path.

### II. Security & Secret Hygiene (NON-NEGOTIABLE)
API keys and credentials MUST never leak in plaintext through read APIs or be accidentally erased:
- Every endpoint returning Provider records MUST mask `api_key` (e.g. `sk-****1234` or `****`).
- Updating a Provider with an empty string (`""`) or `None` for `api_key` MUST preserve the
  previously stored key unchanged.
- `api_key` values MUST support `env:ENV_VAR_NAME` syntax, resolved at runtime via `os.getenv`,
  so secrets do not need to be stored in plaintext on disk.
Rationale: Protects user API credentials in local databases, browser network logs, and UI state.

### III. Unified SSE Streaming Protocol
Chat generation at `POST /api/sessions/{id}/chat` MUST stream over Server-Sent Events
(`text/event-stream`) where every frame follows `data: <json>\n\n`.
- Event types MUST be standardized across V1 and V2: `reasoning` (thinking delta), `delta`
  (content delta), `tool_call` and `tool_result` (reserved for V2 plugin loop), `done`, and
  `error`.
- Partial generated content and reasoning MUST be persisted both on normal completion and on
  client disconnect/abort.
Rationale: Guarantees a consistent real-time UX (typewriter output, collapsible thinking chain,
stop generation) and seamless forward compatibility with V2 tool calling.

### IV. Clean Layering & Plugin Extensibility
Backend responsibilities MUST respect strict module boundaries:
- `backend/app/services/llm_router.py` MUST ONLY handle LiteLLM routing, model-name mapping,
  credential resolution, and connectivity testing.
- `backend/app/services/chat_service.py` MUST own conversation context assembly, message
  truncation/regeneration, SSE streaming orchestration, persistence, and the future V2 tool loop.
- `backend/app/plugins/` MUST remain reserved as the V2 adapter layer unifying OpenAPI Actions,
  MCP servers, and local Python tools under a common `ToolAdapter` interface.
Rationale: Keeps V1 concise while allowing V2 Agent capabilities to plug in without rewriting core
chat or provider logic.

### V. Local-First Simplicity & Spec-Driven Verification
All persistent state MUST live in a local SQLite database (`backend/data/app.db`) whose directory
and schema are auto-created on application startup, enabling 100% local/offline operation with
Ollama.
- Every new feature MUST follow Spec-Driven Development: document specifications, data models,
  and API contracts before writing implementation code.
- Start with the simplest working V1 MVP; defer V2 plugins and V3 multimodal/RAG/sandbox until
  explicitly scoped.

## Technical Constraints & Stack

- **Backend**: Python 3.11+, FastAPI, Uvicorn, aiosqlite, Pydantic v2, LiteLLM, httpx, pytest,
  pytest-asyncio.
- **Frontend**: React 18+, TypeScript, Vite, Tailwind CSS, lucide-react, react-markdown,
  remark-gfm, rehype-highlight.
- **Database**: Local SQLite (`backend/data/app.db`).
- **Dev Proxy**: Frontend Vite dev server MUST proxy `/api` to `http://127.0.0.1:8000`.

## Development Workflow & Quality Gates

- All backend changes MUST pass the full `pytest` suite (with LiteLLM mocked for deterministic
  unit/integration tests).
- All frontend changes MUST pass `npm run build` with zero TypeScript or bundler errors.
- API contracts and database schemas MUST stay synchronized with feature specs under `specs/`
  and design documents under `docs/`.

## Governance

This constitution supersedes ad-hoc practices across the repository. Any amendment requires
updating `.specify/memory/constitution.md` with a semantic version bump (`MAJOR` for breaking
principle removals/redefinitions, `MINOR` for new principles or material expansions, `PATCH` for
clarifications) and verifying alignment with `AGENTS.md`. All feature specs, plans, and
implementations MUST be checked for compliance before completion.

**Version**: 1.0.0 | **Ratified**: 2026-12-18 | **Last Amended**: 2026-12-18
