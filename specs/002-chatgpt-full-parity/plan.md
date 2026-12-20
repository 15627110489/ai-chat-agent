# Implementation Plan & Data Model: ChatGPT Full Parity (M1–M4)

## Unified SQLite Schema (Backward-Compatible Migrations in `backend/app/db.py`)

Existing tables (`providers`, `presets`, `sessions`, `messages`) are preserved and upgraded via idempotent `ALTER TABLE` migrations on startup:

- **`projects`**: `id`, `name`, `description`, `system_prompt`, `created_at`, `updated_at`
- **`sessions` additions**: `project_id TEXT`, `is_pinned INTEGER DEFAULT 0`, `is_archived INTEGER DEFAULT 0`, `active_leaf_id TEXT`
- **`messages` additions**: `parent_id TEXT`, `attachments_json TEXT DEFAULT '[]'`, `tool_calls_json TEXT DEFAULT '[]'`, `usage_json TEXT DEFAULT '{}'`
- **`presets` additions**: `provider_id TEXT`, `model TEXT`, `starter_prompts_json TEXT DEFAULT '[]'`, `enabled_tools_json TEXT DEFAULT '[]'`
- **`attachments`**: `id`, `session_id`, `project_id`, `preset_id`, `filename`, `mime_type`, `size_bytes`, `storage_path`, `extracted_text`, `is_image`, `created_at`
- **`memories`**: `id`, `content`, `category`, `source_session_id`, `is_enabled`, `created_at`, `updated_at`
- **`plugins`**: `id`, `name`, `plugin_type` (`openapi` | `mcp_stdio` | `mcp_sse` | `local_python`), `description`, `config_json`, `is_enabled`, `requires_confirmation`, `created_at`, `updated_at`
- **`settings`**: `key TEXT PRIMARY KEY`, `value_json TEXT NOT NULL`, `updated_at TEXT NOT NULL`

## Backend Module Architecture

```text
backend/app/
├── db.py                     # Schema + idempotent migrations
├── schemas.py                # All V1 + M1-M4 Pydantic models
├── routers/
│   ├── providers.py          # CRUD + test + /fetch-models
│   ├── presets.py            # Enhanced GPTs CRUD
│   ├── projects.py           # Projects CRUD + project files
│   ├── attachments.py        # Upload, parse (PDF/CSV/text/image), serve static uploads
│   ├── chat.py               # Sessions CRUD, pin/archive/export, tree-branch SSE chat, tool confirm
│   ├── memories.py           # Memory CRUD + toggle
│   ├── plugins.py            # OpenAPI / MCP / Local Python plugin CRUD & tool inspection
│   ├── settings.py           # Global settings + usage stats + workspace export/import
│   └── media.py              # Image generation endpoint
├── services/
│   ├── llm_router.py         # LiteLLM routing (vision, tools, streaming, usage, image gen, fetch models)
│   ├── chat_service.py       # Tree-branch assembly, RAG/memory injection, multi-step Tool Loop, HITL
│   ├── file_parser.py        # Image base64 + PDF/CSV/Markdown/code text extraction
│   ├── rag_service.py        # Local chunking & BM25/TF-IDF lexical retrieval
│   └── memory_service.py     # Persistent memory formatting & CRUD helpers
└── plugins/
    ├── __init__.py           # ToolAdapter ABC + ToolRegistry
    ├── web_search.py         # Built-in Web Search + URL reader tool
    ├── code_interpreter.py   # Local isolated Python sandbox + matplotlib chart capture
    ├── memory_tool.py        # Built-in save_memory tool for Agent
    ├── image_gen_tool.py     # Built-in generate_image tool
    ├── openapi_adapter.py    # ChatGPT OpenAPI Actions adapter
    ├── mcp_adapter.py        # MCP stdio / HTTP-SSE adapter
    ├── local_loader.py       # Auto-discover backend/app/plugins/local/*.py
    └── local/
        └── example_tools.py  # Sample local Python tool (calculator/time)
```

## Frontend Modular Architecture

```text
frontend/src/
├── store/
│   └── useAppStore.ts        # Zustand store (sessions, providers, presets, projects, memories, plugins, UI/theme/Canvas)
├── api/client.ts             # Full REST + SSE client for M1-M4
├── types/index.ts            # Full domain & SSE event types
└── components/
    ├── Sidebar.tsx           # Projects, pinned, grouped history, archived toggle, Ctrl+K trigger, settings nav
    ├── ModelSelector.tsx     # Grouped dropdown + capability badges + quick sync
    ├── ChatView.tsx          # Centered Hero, attachment upload/preview, tool toggles (Web/Code/Image), voice input, temp chat
    ├── MessageItem.tsx       # Tree branch `< 1/N >`, KaTeX, Mermaid, Code+Canvas trigger, ToolCall cards, Citations, HITL confirm, TTS read-aloud, Token stats
    ├── CanvasPanel.tsx       # Split-screen live preview (HTML/SVG/Mermaid/Markdown) + code editor
    ├── CommandPalette.tsx    # Ctrl+K global search & quick actions
    ├── ProviderModal.tsx     # Templates, /v1/models auto-sync, connectivity test
    ├── PresetModal.tsx       # Enhanced GPTs (starters, tools, model, knowledge files)
    ├── ProjectModal.tsx      # Project instructions & knowledge base files
    ├── MemoryModal.tsx       # Cross-session Memory manager
    ├── PluginModal.tsx       # OpenAPI Actions, MCP (stdio/SSE), Local Python plugin manager
    └── SettingsModal.tsx     # Theme (dark/light), global toggles, usage telemetry dashboard, backup export/import
```
