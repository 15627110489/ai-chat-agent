# Quickstart Validation Guide (Phase 0 + Phase 1)

## Prerequisites
- Node.js 22+ (tested on v24.12.0)
- `pnpm` 10+ (tested on 12.4.1)

## 1. Install & Verify Static + Unit/Security Gates
```powershell
pnpm install
pnpm verify
pnpm --filter @app/web build
```
Expected:
- `eslint .` exits 0 (300-line cap, no `any`, SDK isolation, slice isolation)
- `tsc --noEmit` exits 0 across `@app/contracts`, `@app/server`, `@app/web`
- Vitest passes all unit, integration, and `*.security.test.ts` suites
- Vite emits production assets into `apps/web/dist/`

## 2. Run in Deterministic Mock Mode
```powershell
$env:MOCK_ENGINE = "1"
pnpm dev
```
- Backend: `http://127.0.0.1:8000` (`GET /api/health` -> `{ ok: true, mode: "mock" }`)
- Frontend: `http://127.0.0.1:5173`

## 3. Manual Smoke Scenarios
1. Create a new session and send `/mock-reasoning`: confirm collapsible reasoning card, Markdown
   table, code block copy button, and automatic session title update.
2. Send `/mock-tools`: confirm collapsible tool call/result cards render and persist on reload.
3. Send `/mock-canvas`: confirm canvas patch pill appears and opens preview in the right workbench.
4. Send `/mock-error`: confirm partial output is saved, error banner shows `ERR_CODEX_TURN_FAILED`,
   and subsequent sends work immediately (turn lock released).
5. Edit an earlier user message and resend: confirm `< 1/2 >` branch switcher appears and toggling
   preserves both branches.
6. Click **Stop** mid-stream on a normal prompt: confirm partial response persists after reload.
7. Open **Settings**: check Codex status (no email/account ID), add a provider with a secret key,
   confirm masking, edit name leaving API key blank, confirm `has_api_key` remains `true`.
8. Inspect `apps/server/data/logs/dev.jsonl`: confirm structured JSONL entries include `turnId`.
