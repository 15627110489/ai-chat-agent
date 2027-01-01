# API Contract Reference: Core Microkernel (Phase 0 + Phase 1)

All request/response bodies and SSE frames are validated at runtime against `@app/contracts`
(`packages/contracts/src/core/`). Error responses conform to `ApiErrorSchema`:
`{ code: string, message: string, turn_id?: string, details?: unknown }`.

| Method & Path | Request | Response | Notes |
| :--- | :--- | :--- | :--- |
| `GET /api/health` | — | `{ ok: true, mode: 'codex' \| 'mock' }` | Health probe |
| `GET /api/codex/status` | — | `CodexStatusSchema` | Never returns email/account ID |
| `GET /api/providers` | — | `ProviderSchema[]` | `api_key` masked or `env:VAR` |
| `POST /api/providers` | `ProviderCreateSchema` | `201 ProviderSchema` | Atomic `is_default` switch |
| `PUT /api/providers/:id` | `ProviderUpdateSchema` | `ProviderSchema` | Empty/omitted `api_key` keeps old key |
| `DELETE /api/providers/:id` | — | `{ ok: true }` | `404` if missing |
| `GET /api/sessions` | — | `SessionSummarySchema[]` | Ordered by `is_pinned DESC, updated_at DESC` |
| `POST /api/sessions` | `SessionCreateSchema` | `201 SessionSummarySchema` | Defaults applied from settings if omitted |
| `GET /api/sessions/:id` | — | `SessionDetailSchema` | Includes full tree `messages[]` |
| `PATCH /api/sessions/:id` | `SessionUpdateSchema` | `SessionSummarySchema` | Changing `active_leaf_id` clears `codex_thread_id` |
| `DELETE /api/sessions/:id` | — | `{ ok: true }` | Cascades delete to `messages` |
| `POST /api/sessions/:id/chat` | `ChatRequestSchema` | `text/event-stream` (`SSEEventSchema`) | `409 ERR_CHAT_TURN_IN_PROGRESS` if locked |
| `POST /api/sessions/:id/abort` | — | `{ ok: true, aborted: boolean }` | Triggers abort & partial persist |
| `POST /api/attachments` | `multipart/form-data` (`file`, optional `session_id`) | `201 AttachmentSchema` | Stored in `apps/server/data/uploads/<id>` |
| `GET /api/attachments/:id/file` | — | Binary stream | Path guard -> `403 ERR_CORE_PATH_TRAVERSAL` |
| `GET /api/settings` | — | Personalization JSON object | Defaults if unset |
| `PUT /api/settings` | Partial personalization JSON | Merged personalization JSON | Persisted in `settings` table |
| `POST /api/dev/client-log` | `{ level, message, code?, stack?, turnId? }` | `{ ok: true }` | Mounted in dev mode only; appends to `dev.jsonl` |

## SSE Frame Format
Every SSE frame emitted by `POST /api/sessions/:id/chat` is formatted as:
`data: <JSON matching SSEEventSchema>\n\n`

Event variants: `status`, `reasoning`, `delta`, `tool_call`, `tool_result`, `canvas_patch`,
`done` (includes `turn_id`, `user_message_id`, `assistant_message_id`, `session_title`,
`codex_thread_id`, `usage`), `error`.
