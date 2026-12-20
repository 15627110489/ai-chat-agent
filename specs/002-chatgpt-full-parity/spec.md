# Feature Specification: ChatGPT Full Parity Engineering Suite (M1–M4)

**Feature Branch**: `002-chatgpt-full-parity`
**Created**: 2026-12-18
**Status**: Active

## Overview

Elevate AI Chat Agent from V1 MVP to a full-featured, local-first ChatGPT-equivalent engineering suite while preserving 100% multi-model freedom (OpenAI, Anthropic, Gemini, DeepSeek, Ollama, OpenAI-compatible relays) and local SQLite persistence.

## Milestones & User Stories

### Milestone 1 (P1): Core ChatGPT UX, Branching, Multimodal, Canvas & Architecture
- **US-M1.1 Tree-Structured Branching**: Editing a user message or regenerating an assistant reply creates a sibling branch rather than destroying prior versions; users switch versions via `< 1/N >` controls.
- **US-M1.2 Multimodal & File Attachments**: Users drag/paste/upload images (sent as multimodal vision parts) and documents/code (`PDF`, `TXT`, `MD`, `CSV`, `JSON`, source files) whose text is extracted and attached to context.
- **US-M1.3 Rich Rendering & Canvas/Artifacts**: Assistant output renders LaTeX math (KaTeX), Mermaid diagrams, and interactive HTML/SVG/code blocks that open in a right-hand split-screen **Canvas/Artifacts** live preview & edit panel.
- **US-M1.4 Workspace & Model Discovery**: Projects (folders with project-level instructions), temporary chats (not persisted), pin/archive/export (Markdown & JSON), one-click `/v1/models` sync, light/dark theme toggle, keyboard shortcuts (`Ctrl+K` search, `Ctrl+Shift+O` new chat), and Zustand modular state management.

### Milestone 2 (P1): Agent Tool Loop, Web Search & Code Interpreter
- **US-M2.1 Multi-Step Tool Calling Engine**: `chat_service.py` executes iterative tool-calling loops emitting standardized SSE `tool_call` and `tool_result` frames, rendered as collapsible execution cards in UI, with Human-in-the-Loop confirmation for high-risk tools.
- **US-M2.2 Web Search**: Built-in zero-key web search + webpage reader (with optional Tavily/Brave/SearXNG configuration) returning structured citation cards in the assistant message.
- **US-M2.3 Code Interpreter**: Local isolated Python execution sandbox returning stdout/stderr and auto-capturing generated Matplotlib/image charts rendered inline in the conversation.

### Milestone 3 (P2): Long-Term Memory, Enhanced GPTs & Local RAG
- **US-M3.1 Cross-Session Memory**: Manageable persistent user memories (view, add, edit, delete, toggle global memory, plus automatic memory extraction tool/command).
- **US-M3.2 Enhanced Custom GPTs**: Presets upgraded with default provider/model, conversation starter chips, enabled tools selection, and attached knowledge files.
- **US-M3.3 Local Knowledge Base (RAG)**: Chunked TF-IDF/BM25-style local retrieval over files uploaded to Projects or GPTs, injected into prompt context with source attributions.

### Milestone 4 (P2): Plugin Ecosystem (MCP / OpenAPI / Local Python), Voice, Image Gen & Telemetry
- **US-M4.1 Unified Plugin Manager**: Full `ToolAdapter` implementations for **OpenAPI Actions** (Swagger/OpenAPI JSON import), **MCP** (`stdio` & `HTTP/SSE`), and **Local Python** (`backend/app/plugins/local/*.py` auto-discovery).
- **US-M4.2 Voice & Image Generation**: Browser speech-to-text input + read-aloud TTS playback, plus in-chat image generation tool backed by configured image-capable provider.
- **US-M4.3 Usage Telemetry & Import/Export**: Per-message & global token/latency/speed tracking dashboard and full workspace backup export/import.
