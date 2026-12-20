# Research & Technical Decisions: Multi-Model Chat Agent MVP (V1)

## 1. LiteLLM Model Mapping & Credential Resolution

- **Decision**: Centralize all model-name mapping, `api_base` defaults, and `env:VAR` resolution inside `backend/app/services/llm_router.py`.
- **Mapping Rules**:
  - `openai_compatible`: Prefix model with `openai/` (unless already prefixed with `openai/`), pass `api_base` and resolved `api_key`.
  - `ollama`: Prefix model with `ollama/` (unless already prefixed with `ollama/`), default `api_base` to `http://localhost:11434`.
  - `openai`: Pass model as-is (or `openai/` if needed), pass optional `api_base` and `api_key`.
  - `anthropic`: Prefix with `anthropic/` if not already prefixed; pass optional `api_base` and `api_key`.
  - `gemini`: Prefix with `gemini/` if not already prefixed; pass optional `api_base` and `api_key`.
- **Credential Resolution**:
  - If `api_key` starts with `env:`, read `os.getenv(var_name)`. If unset or empty, raise a descriptive `ValueError(f"Environment variable '{var_name}' is not set")`.
  - Masking rule for read responses: if `api_key` starts with `env:`, return the `env:VAR_NAME` reference intact (it contains no secret); if empty/None, return `""`; if length > 8, return `f"{key[:3]}****{key[-4:]}"`; otherwise return `"****"`.
- **Rationale**: Matches Constitution Principles I & II, avoids vendor lock-in, and handles `env:` references cleanly in the UI without leaking secrets.
- **Alternatives considered**: Direct OpenAI/Anthropic/Google SDKs (rejected: duplicates streaming/auth code and violates Constitution I).

## 2. Reasoning Content Extraction Across Models

- **Decision**: When iterating over LiteLLM async stream chunks (`await litellm.acompletion(..., stream=True)`), inspect each choice's `delta` for both `reasoning_content` (used by DeepSeek-R1, Qwen, OpenAI-compatible reasoning relays) and `reasoning` (fallback attribute some providers emit), emitting `{"type": "reasoning", "content": ...}` frames; emit `{"type": "delta", "content": ...}` for `delta.content`.
- **Rationale**: Guarantees seamless thinking-chain display across DeepSeek-R1, Claude thinking, Gemini thinking, and compatible proxies.
- **Alternatives considered**: Parsing `<think>...</think>` tags only (rejected as primary mechanism because native `reasoning_content` is structured; optional fallback can be handled cleanly without breaking normal text).

## 3. SSE Streaming & Disconnect/Abort Persistence

- **Decision**: Use FastAPI `StreamingResponse` with `media_type="text/event-stream"` and headers `Cache-Control: no-cache`, `Connection: keep-alive`, `X-Accel-Buffering: no`. Wrap the async generator in `try / except asyncio.CancelledError / finally` so that if the client aborts (via `AbortController`) or disconnects mid-stream, any accumulated `content` or `reasoning_content` is persisted to SQLite in the `finally` block (using an independent save task/connection if needed so cancellation doesn't drop the DB write).
- **Rationale**: Satisfies FR-010 and SC-004, ensuring partial responses survive page reloads.
- **Alternatives considered**: Persisting only after `done` (rejected: loses partial output on Stop Generation).

## 4. Truncate-and-Regenerate Flow

- **Decision**: `POST /api/sessions/{id}/chat` accepts optional `truncate_from_message_id: str | None`.
  - **Edit & Resend (user message)**: Frontend sends `truncate_from_message_id = userMsg.id` and `content = editedText`. Backend deletes that message and all subsequent messages in the session (ordered by `created_at` / rowid), inserts the new user message with `editedText`, and streams a new assistant reply.
  - **Regenerate (assistant message)**: Frontend sends `truncate_from_message_id = assistantMsg.id` and `content = null` (or omitted). Backend deletes that assistant message and all subsequent messages, then re-runs generation using the remaining conversation history ending at the preceding user message.
- **Rationale**: A single clean backend primitive handles both Edit-and-Resend and Regenerate with atomic history consistency.
- **Alternatives considered**: Separate `/regenerate` and `/edit` endpoints (rejected: duplicates streaming logic).

## 5. Frontend SSE Consumption

- **Decision**: Use native `fetch()` + `ReadableStream` (`response.body.getReader()`) + `TextDecoder` + `AbortController` in `frontend/src/api/client.ts` instead of `EventSource`.
- **Rationale**: `EventSource` only supports `GET` requests, whereas `POST /api/sessions/{id}/chat` carries a JSON request body and requires `AbortController` for immediate Stop Generation.
- **Alternatives considered**: `@microsoft/fetch-event-source` (rejected: unnecessary dependency when a 30-line SSE line parser is rock-solid and zero-dep).
