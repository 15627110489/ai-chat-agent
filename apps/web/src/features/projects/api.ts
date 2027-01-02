import type {
  Project,
  ProjectCreate,
  ProjectUpdate,
  WorkspaceFilesResponse,
} from '@app/contracts';
import { getDesktopAuthHeaders } from '../../core/api/desktopToken';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const authHeaders = await getDesktopAuthHeaders();
  const response = await fetch(url, {
    ...init,
    headers: {
      ...authHeaders,
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!response.ok) {
    const text = await response.text();
    let message = `HTTP ${response.status}`;
    try {
      const parsed = JSON.parse(text) as { code?: string; message?: string };
      message =
        parsed.code && parsed.message ? `${parsed.code}: ${parsed.message}` : parsed.message || message;
    } catch {
      if (text) {
        message = text;
      }
    }
    throw new Error(message);
  }
  return (await response.json()) as T;
}

export const projectsApi = {
  list: () => requestJson<Project[]>('/api/projects'),
  create: (data: ProjectCreate) =>
    requestJson<Project>('/api/projects', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: ProjectUpdate) =>
    requestJson<Project>(`/api/projects/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/projects/${id}`, { method: 'DELETE' }),
  listFiles: (id: string, subPath = '') => {
    const query = subPath ? `?path=${encodeURIComponent(subPath)}` : '';
    return requestJson<WorkspaceFilesResponse>(`/api/projects/${id}/files${query}`);
  },
  searchFiles: (id: string, keyword: string, limit = 30) =>
    requestJson<WorkspaceFilesResponse>(
      `/api/projects/${id}/files?query=${encodeURIComponent(keyword)}&limit=${limit}`,
    ),
  readFileSnippet: (id: string, relPath: string) =>
    requestJson<{ path: string; content: string; truncated: boolean }>(
      `/api/projects/${id}/file-content?relPath=${encodeURIComponent(relPath)}`,
    ),
};
