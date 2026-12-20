# Data Model: Multi-Model Chat Agent MVP (V1)

All entities are stored in local SQLite (`backend/data/app.db`) with foreign keys enabled (`PRAGMA foreign_keys = ON`). All primary keys are UUIDv4 strings (`TEXT PRIMARY KEY`), and all timestamps are ISO-8601 UTC strings (`TEXT NOT NULL`).

## Entities & SQLite Schema

### 1. `Provider` (`providers` table)

Represents a configured LLM service provider.

| Field | SQLite Type | Constraints & Validation Rules |
| --- | --- | --- |
| `id` | `TEXT` | Primary key, UUIDv4 |
| `name` | `TEXT` | Required, non-empty trimmed string, max length 100 |
| `provider_type` | `TEXT` | Required enum: `"openai" \| "anthropic" \| "gemini" \| "ollama" \| "openai_compatible"` |
| `base_url` | `TEXT` | Optional (nullable/empty string allowed); when provided must be a valid `http://` or `https://` URL |
| `api_key` | `TEXT` | Optional (default `""`); supports raw key or `env:ENV_VAR_NAME`; MUST be masked on all read responses; on update, `None` or `""` MUST preserve existing stored value |
| `models_json` | `TEXT` | Required JSON array of non-empty model ID strings (exposed as `models: list[str]` in API) |
| `supports_tools` | `INTEGER` | Boolean (`0` or `1`), default `1` (reserved for V2 tool calling compatibility) |
| `is_enabled` | `INTEGER` | Boolean (`0` or `1`), default `1` |
| `created_at` | `TEXT` | Required ISO-8601 UTC timestamp |
| `updated_at` | `TEXT` | Required ISO-8601 UTC timestamp |

### 2. `Preset` (`presets` table)

Represents a reusable role/persona preset.

| Field | SQLite Type | Constraints & Validation Rules |
| --- | --- | --- |
| `id` | `TEXT` | Primary key, UUIDv4 |
| `name` | `TEXT` | Required, non-empty trimmed string, max length 100 |
| `description` | `TEXT` | Optional, default `""`, max length 500 |
| `system_prompt` | `TEXT` | Required, non-empty string |
| `default_temperature` | `REAL` | Required float, range `0.0 <= default_temperature <= 2.0`, default `0.7` |
| `created_at` | `TEXT` | Required ISO-8601 UTC timestamp |
| `updated_at` | `TEXT` | Required ISO-8601 UTC timestamp |

### 3. `Session` (`sessions` table)

Represents a chat conversation thread.

| Field | SQLite Type | Constraints & Validation Rules |
| --- | --- | --- |
| `id` | `TEXT` | Primary key, UUIDv4 |
| `title` | `TEXT` | Required string, default `"新对话"`, max length 200; auto-updated to first 20 chars of first user message when still default |
| `provider_id` | `TEXT` | Optional foreign key referencing `providers(id)` with `ON DELETE SET NULL` |
| `model` | `TEXT` | Optional model identifier string (nullable) |
| `system_prompt` | `TEXT` | Optional string, default `""` |
| `temperature` | `REAL` | Required float, range `0.0 <= temperature <= 2.0`, default `0.7` |
| `created_at` | `TEXT` | Required ISO-8601 UTC timestamp |
| `updated_at` | `TEXT` | Required ISO-8601 UTC timestamp |

### 4. `Message` (`messages` table)

Represents a single turn in a chat session.

| Field | SQLite Type | Constraints & Validation Rules |
| --- | --- | --- |
| `id` | `TEXT` | Primary key, UUIDv4 |
| `session_id` | `TEXT` | Required foreign key referencing `sessions(id)` with `ON DELETE CASCADE` |
| `role` | `TEXT` | Required enum: `"user" \| "assistant" \| "system"` |
| `content` | `TEXT` | Required string (may be `""` if assistant only produced reasoning before abort) |
| `reasoning_content` | `TEXT` | Optional string (nullable, stores thinking chain text) |
| `provider_id` | `TEXT` | Optional string (records which provider generated the message) |
| `model` | `TEXT` | Optional string (records which model generated the message) |
| `created_at` | `TEXT` | Required ISO-8601 UTC timestamp |

## Relationships & Indexes

- `Session.provider_id` → `Provider.id` (`ON DELETE SET NULL`): deleting a provider never deletes past sessions or messages.
- `Message.session_id` → `Session.id` (`ON DELETE CASCADE`): deleting a session removes all its messages cleanly.
- Index `idx_messages_session_created` on `messages(session_id, created_at, rowid)` for fast ordered message loading and truncation.
- Index `idx_sessions_updated` on `sessions(updated_at DESC)` for sidebar ordering.

## State Transitions

- **Session auto-title**: `"新对话"` → `content.strip()[:20]` upon the first user message in the session.
- **Message truncation**: Deleting from `truncate_from_message_id` removes the target message and every message in the same session with `rowid >= target.rowid`.
- **Streaming assistant message**: Created/persisted upon stream completion (`done`) or client cancellation/error (if non-empty `content` or `reasoning_content` was accumulated).
