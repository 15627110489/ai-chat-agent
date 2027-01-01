# Data Model: Pure TypeScript Monorepo Core (Phase 0 + Phase 1)

All tables live in `apps/server/src/core/db/schema.ts` (Core Lock zone). SQLite initializes with
`PRAGMA journal_mode = WAL;` (for file-backed DBs) and `PRAGMA foreign_keys = ON;`.

## 1. `providers`
- `providers.id`: `TEXT PRIMARY KEY` (UUID/prefixed ID)
- `providers.name`: `TEXT NOT NULL` (1..100 chars trimmed per `ProviderCreateSchema`)
- `providers.provider_type`: `TEXT NOT NULL DEFAULT 'codex_sdk'` (literal `'codex_sdk'`)
- `providers.base_url`: `TEXT NOT NULL DEFAULT ''`
- `providers.api_key`: `TEXT NOT NULL DEFAULT ''` (plaintext or `env:VAR_NAME`; NEVER returned unmasked)
- `providers.models_json`: `TEXT NOT NULL DEFAULT '[]'` (JSON `string[]`)
- `providers.is_default`: `INTEGER NOT NULL DEFAULT 0` (boolean `0`/`1`)
- `providers.is_enabled`: `INTEGER NOT NULL DEFAULT 1` (boolean `0`/`1`)
- `providers.created_at`: `TEXT NOT NULL` (ISO-8601)
- `providers.updated_at`: `TEXT NOT NULL` (ISO-8601)

Validation rules:
- Updating with `api_key === ''` or `undefined` MUST preserve existing `providers.api_key`.
- Only one provider may have `is_default = 1`; setting `is_default = true` clears previous defaults
  in a transaction.

## 2. `sessions`
- `sessions.id`: `TEXT PRIMARY KEY`
- `sessions.title`: `TEXT NOT NULL DEFAULT '新对话'` (1..200 chars trimmed per `SessionCreateSchema`)
- `sessions.project_id`: `TEXT NULL` (reserved for Phase 2 `projects` slice)
- `sessions.provider_id`: `TEXT NULL` (optional soft reference to `providers.id`)
- `sessions.model`: `TEXT NULL`
- `sessions.system_prompt`: `TEXT NOT NULL DEFAULT ''`
- `sessions.sandbox_mode`: `TEXT NOT NULL DEFAULT 'read_only'` (`'read_only' | 'workspace_write'`)
- `sessions.reasoning_effort`: `TEXT NOT NULL DEFAULT 'low'` (`'low' | 'medium' | 'high'`)
- `sessions.active_leaf_id`: `TEXT NULL` (current leaf `messages.id`)
- `sessions.codex_thread_id`: `TEXT NULL` (Strategy A thread continuation pointer)
- `sessions.compacted_summary`: `TEXT NOT NULL DEFAULT ''`
- `sessions.is_pinned`: `INTEGER NOT NULL DEFAULT 0`
- `sessions.is_archived`: `INTEGER NOT NULL DEFAULT 0`
- `sessions.created_at`: `TEXT NOT NULL`
- `sessions.updated_at`: `TEXT NOT NULL`

Index: `idx_sessions_updated_at ON sessions (updated_at DESC)`.

## 3. `messages`
- `messages.id`: `TEXT PRIMARY KEY`
- `messages.session_id`: `TEXT NOT NULL REFERENCES sessions(id) ON DELETE CASCADE`
- `messages.parent_id`: `TEXT NULL` (sibling branches share the same `parent_id`)
- `messages.role`: `TEXT NOT NULL` (`'user' | 'assistant' | 'system'`)
- `messages.parts_json`: `TEXT NOT NULL DEFAULT '[]'` (JSON `MessagePart[]` validated by `MessagePartSchema`)
- `messages.provider_id`: `TEXT NULL`
- `messages.model`: `TEXT NULL`
- `messages.usage_json`: `TEXT NULL` (JSON `MessageUsage` validated by `UsageSchema`)
- `messages.turn_id`: `TEXT NULL`
- `messages.created_at`: `TEXT NOT NULL`

Indexes:
- `idx_messages_session_created ON messages (session_id, created_at)`
- `idx_messages_parent_id ON messages (parent_id)`

## 4. `attachments`
- `attachments.id`: `TEXT PRIMARY KEY`
- `attachments.session_id`: `TEXT NULL`
- `attachments.project_id`: `TEXT NULL`
- `attachments.filename`: `TEXT NOT NULL`
- `attachments.mime_type`: `TEXT NOT NULL`
- `attachments.size_bytes`: `INTEGER NOT NULL` (`>= 0`)
- `attachments.storage_path`: `TEXT NOT NULL` (relative filename inside `uploadsDir`)
- `attachments.extracted_text`: `TEXT NOT NULL DEFAULT ''`
- `attachments.is_image`: `INTEGER NOT NULL DEFAULT 0`
- `attachments.created_at`: `TEXT NOT NULL`

Index: `idx_attachments_session_id ON attachments (session_id)`.

## 5. `settings`
- `settings.key`: `TEXT PRIMARY KEY`
- `settings.value_json`: `TEXT NOT NULL`
- `settings.updated_at`: `TEXT NOT NULL`

Known personalization key (`personalization`):
```json
{
  "nickname": "",
  "tone": "balanced",
  "custom_instructions": "",
  "default_sandbox_mode": "read_only",
  "default_reasoning_effort": "low"
}
```
