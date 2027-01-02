import type { McpProbeResult, McpServer, McpServerCreate, McpServerUpdate } from '@app/contracts';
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

export const mcpApi = {
  list: () => requestJson<McpServer[]>('/api/mcp/servers'),
  create: (data: McpServerCreate) =>
    requestJson<McpServer>('/api/mcp/servers', { method: 'POST', body: JSON.stringify(data) }),
  update: (id: string, data: McpServerUpdate) =>
    requestJson<McpServer>(`/api/mcp/servers/${id}`, { method: 'PUT', body: JSON.stringify(data) }),
  remove: (id: string) =>
    requestJson<{ ok: boolean }>(`/api/mcp/servers/${id}`, { method: 'DELETE' }),
  probe: (id: string) =>
    requestJson<McpProbeResult>(`/api/mcp/servers/${id}/probe`, { method: 'POST' }),
};
