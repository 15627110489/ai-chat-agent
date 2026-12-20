# Quickstart & Validation Guide: Multi-Model Chat Agent MVP (V1)

## Prerequisites

- Python 3.11+ (`python --version`)
- Node.js 18+ & npm (`node --version`, `npm --version`)
- Windows PowerShell (for `start.ps1`)

## 1. Install Dependencies

```powershell
# Backend
cd backend
python -m pip install -r requirements.txt

# Frontend
cd ..\frontend
npm install
```

## 2. Run Automated Verification

```powershell
# Backend unit & integration tests (LiteLLM mocked)
cd backend
pytest -v

# Frontend TypeScript check & production build
cd ..\frontend
npm run build
```

## 3. Launch Application

From repository root:

```powershell
.\start.ps1
```

- Backend API: `http://127.0.0.1:8000` (health: `GET /api/health`)
- Frontend UI: `http://127.0.0.1:5173` (proxies `/api/*` → `http://127.0.0.1:8000`)

## 4. End-to-End Smoke Validation Scenarios

1. **Provider Configuration & Key Hygiene** (see [contracts/api.md](./contracts/api.md)):
   - Create a provider via `POST /api/providers` with a test key (`sk-test-secret-123456`).
   - Verify `GET /api/providers` returns masked `api_key` (`sk-****3456`).
   - Update provider name via `PUT /api/providers/{id}` with `api_key: ""` and confirm the stored key is preserved.
2. **Role Preset Management**:
   - Create, list, update, and delete a preset via `/api/presets`.
3. **Session & Streaming Chat**:
   - Create a session via `POST /api/sessions`, open UI at `http://127.0.0.1:5173`, select provider/model, send a message, verify SSE streaming, collapsible reasoning panel, Markdown/code copy, Stop Generation, Regenerate, and Edit-and-Resend.
4. **Cleanup**:
   - Delete temporary smoke-test sessions/providers so the local DB remains clean.
