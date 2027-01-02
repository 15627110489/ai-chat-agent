import type {
  Attachment,
  CodexStatus,
  Provider,
  ProviderCreate,
  ProviderModelsResponse,
  ProviderUpdate,
  ReasoningEffort,
  SandboxMode,
  SessionCreate,
  SessionDetail,
  SessionSummary,
  SessionUpdate,
} from '@app/contracts';
import { getDesktopAuthHeaders } from './desktopToken';

export interface PersonalizationSettings {
  nickname: string;
  tone: 'concise' | 'balanced' | 'detailed' | 'friendly';
  custom_instructions: string;
  default_sandbox_mode: SandboxMode;
  default_reasoning_effort: ReasoningEffort;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getDesktopAuthHeaders();
  const response = await fetch(url, {
    ...init,
    headers: {
      ...authHeaders,
      ...(init?.body instanceof FormData ? {} : { 'Content-Type': 'application/json' }),
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const text = await response.text();
    let message = `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(text) as { code?: string; message?: string };
      message = parsed.code && parsed.message ? `${parsed.code}: ${parsed.message}` : parsed.message || message;
    } catch {
      if (text) {
        message = text;
      }
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export const apiClient = {
  health: () => requestJson<{ ok: boolean; mode: string }>('/api/health'),
  codexStatus: () => requestJson<CodexStatus>('/api/codex/status'),
  listProviders: () => requestJson<Provider[]>('/api/providers'),
  listProviderModels: () => requestJson<ProviderModelsResponse>('/api/providers/models'),
  createProvider: (data: ProviderCreate) =>
    requestJson<Provider>('/api/providers', { method: 'POST', body: JSON.stringify(data) }),
  updateProvider: (id: string, data: ProviderUpdate) =>
    requestJson<Provider>(`/api/providers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  deleteProvider: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/providers/${id}`, { method: 'DELETE' }),
  listSessions: () => requestJson<SessionSummary[]>('/api/sessions'),
  createSession: (data?: Partial<SessionCreate>) =>
    requestJson<SessionSummary>('/api/sessions', { method: 'POST', body: JSON.stringify(data ?? {}) }),
  getSession: (id: string) => requestJson<SessionDetail>(`/api/sessions/${id}`),
  updateSession: (id: string, data: SessionUpdate) =>
    requestJson<SessionSummary>(`/api/sessions/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
  deleteSession: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/sessions/${id}`, { method: 'DELETE' }),
  abortSession: (id: string) =>
    requestJson<{ ok: boolean; aborted: boolean }>(`/api/sessions/${id}/abort`, { method: 'POST' }),
  getSettings: () => requestJson<PersonalizationSettings>('/api/settings'),
  updateSettings: (patch: Partial<PersonalizationSettings>) =>
    requestJson<PersonalizationSettings>('/api/settings', { method: 'PUT', body: JSON.stringify(patch) }),
  uploadAttachment: (file: File, sessionId?: string | null) => {
    const form = new FormData();
    form.append('file', file);
    if (sessionId) {
      form.append('session_id', sessionId);
    }
    return requestJson<Attachment>('/api/attachments', { method: 'POST', body: form });
  },
};
