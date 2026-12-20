# API Contract: Multi-Model Chat Agent MVP (V1)

Base URL: `http://127.0.0.1:8000` (proxied via Vite `/api` in development).
All JSON requests and responses use UTF-8 `application/json`, except `POST /api/sessions/{id}/chat` which returns `text/event-stream`.

---

## 1. Health Check

- `GET /api/health` → `200 OK`
  ```json
  { "status": "ok" }
  ```

---

## 2. Providers (`/api/providers`)

### `GET /api/providers`
List all providers (ordered by `created_at ASC`). `api_key` is ALWAYS masked.
- Response `200 OK`: `ProviderResponse[]`
  ```json
  [
    {
      "id": "uuid",
      "name": "DeepSeek",
      "provider_type": "openai_compatible",
      "base_url": "https://api.deepseek.com/v1",
      "api_key": "sk-****1234",
      "has_api_key": true,
      "models": ["deepseek-chat", "deepseek-reasoner"],
      "supports_tools": true,
      "is_enabled": true,
      "created_at": "2026-12-18T04:00:00Z",
      "updated_at": "2026-12-18T04:00:00Z"
    }
  ]
  ```

### `POST /api/providers`
Create a new provider.
- Request Body (`ProviderCreate`):
  ```json
  {
    "name": "DeepSeek",
    "provider_type": "openai_compatible",
    "base_url": "https://api.deepseek.com/v1",
    "api_key": "env:DEEPSEEK_API_KEY",
    "models": ["deepseek-chat", "deepseek-reasoner"],
    "supports_tools": true,
    "is_enabled": true
  }
  ```
- Response `201 Created`: `ProviderResponse` (with masked `api_key`).

### `PUT /api/providers/{id}`
Update an existing provider. If `api_key` is omitted, `null`, or `""`, the existing stored `api_key` MUST be preserved.
- Request Body (`ProviderUpdate`): same fields as `ProviderCreate` (all optional or full payload; `api_key` optional/nullable).
- Response `200 OK`: `ProviderResponse` (with masked `api_key`).
- Error `404 Not Found` if provider does not exist.

### `DELETE /api/providers/{id}`
Delete a provider.
- Response `204 No Content` (or `200 OK` `{"deleted": true}`).
- Error `404 Not Found` if provider does not exist.

### `POST /api/providers/{id}/test`
Test connectivity for a provider and model via LiteLLM (`max_tokens=1`).
- Request Body (`ProviderTestRequest`, optional):
  ```json
  { "model": "deepseek-chat" }
  ```
  If `model` is omitted, uses the first model in `provider.models`.
- Response `200 OK`:
  ```json
  {
    "ok": true,
    "latency_ms": 342,
    "model": "deepseek-chat",
    "error": null
  }
  ```
  On upstream or credential failure, returns `200 OK` with `"ok": false`, `"latency_ms": <int>`, `"error": "<readable message>"`.
- Error `404 Not Found` if provider does not exist; `400 Bad Request` if no model is specified and provider has an empty model list.

---

## 3. Role Presets (`/api/presets`)

### `GET /api/presets`
List all presets ordered by `updated_at DESC`.
- Response `200 OK`: `PresetResponse[]`

### `POST /api/presets`
Create a preset.
- Request Body (`PresetCreate`):
  ```json
  {
    "name": "资深全栈工程师",
    "description": "注重工程规范与代码质量",
    "system_prompt": "你是一位资深全栈工程师...",
    "default_temperature": 0.3
  }
  ```
- Response `201 Created`: `PresetResponse`

### `PUT /api/presets/{id}`
Update a preset.
- Request Body (`PresetUpdate`)
- Response `200 OK`: `PresetResponse`
- Error `404 Not Found`

### `DELETE /api/presets/{id}`
Delete a preset.
- Response `204 No Content`
- Error `404 Not Found`

---

## 4. Sessions & Chat (`/api/sessions`)

### `GET /api/sessions`
List all sessions ordered by `updated_at DESC` (without full messages array).
- Response `200 OK`: `SessionSummary[]`

### `POST /api/sessions`
Create a new session.
- Request Body (`SessionCreate`, all fields optional):
  ```json
  {
    "title": "新对话",
    "provider_id": "uuid-or-null",
    "model": "deepseek-chat",
    "system_prompt": "",
    "temperature": 0.7
  }
  ```
- Response `201 Created`: `SessionDetail` (with `messages: []`).

### `GET /api/sessions/{id}`
Get session details including ordered `messages`.
- Response `200 OK`: `SessionDetail`
  ```json
  {
    "id": "uuid",
    "title": "新对话",
    "provider_id": "uuid",
    "model": "deepseek-chat",
    "system_prompt": "",
    "temperature": 0.7,
    "created_at": "2026-12-18T04:00:00Z",
    "updated_at": "2026-12-18T04:00:00Z",
    "messages": [
      {
        "id": "msg-uuid",
        "session_id": "uuid",
        "role": "user",
        "content": "你好",
        "reasoning_content": null,
        "provider_id": null,
        "model": null,
        "created_at": "2026-12-18T04:00:01Z"
      }
    ]
  }
  ```
- Error `404 Not Found`

### `PATCH /api/sessions/{id}`
Partially update session metadata (`title`, `provider_id`, `model`, `system_prompt`, `temperature`).
- Response `200 OK`: `SessionSummary`
- Error `404 Not Found`

### `DELETE /api/sessions/{id}`
Delete a session and cascade-delete its messages.
- Response `204 No Content`
- Error `404 Not Found`

### `POST /api/sessions/{id}/chat`
Stream an assistant reply over SSE (`text/event-stream`).

- Request Body (`ChatRequest`):
  ```json
  {
    "content": "请解释量子纠缠",
    "provider_id": "uuid-optional-override",
    "model": "deepseek-reasoner-optional-override",
    "temperature": 0.7,
    "truncate_from_message_id": null
  }
  ```
  - Normal send: `content` is non-empty string, `truncate_from_message_id` is `null`.
  - Edit & Resend: `truncate_from_message_id` = target user message ID, `content` = edited non-empty string.
  - Regenerate: `truncate_from_message_id` = target assistant message ID, `content` is `null` or omitted.
  - Validation errors (e.g. missing provider/model, blank content without regenerate, non-existent session) return HTTP `400` or `404` JSON before streaming starts.

- SSE Response Frames (`data: <json>\n\n`):
  1. Reasoning delta (0..N frames):
     ```json
     { "type": "reasoning", "content": "让我先思考..." }
     ```
  2. Content delta (0..N frames):
     ```json
     { "type": "delta", "content": "量子纠缠是指..." }
     ```
  3. V2 reserved events (not emitted in V1, typed in frontend/backend for forward compatibility):
     ```json
     { "type": "tool_call", "name": "...", "arguments": {} }
     { "type": "tool_result", "name": "...", "output": "..." }
     ```
  4. Completion frame (1 frame on normal completion):
     ```json
     {
       "type": "done",
       "user_message_id": "uuid-or-null",
       "assistant_message_id": "uuid",
       "session_title": "请解释量子纠缠"
     }
     ```
  5. Error frame (if upstream fails mid-stream):
     ```json
     { "type": "error", "message": "Upstream error: ..." }
     ```
