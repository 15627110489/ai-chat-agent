import type {
  Attachment,
  Automation,
  BrowserPageData,
  ChatRequestPayload,
  CodexStatus,
  FileTreeNode,
  GoalItem,
  HookConfig,
  LibraryItem,
  Memory,
  Plugin,
  PluginPayload,
  Preset,
  PresetPayload,
  Project,
  ProjectContextInfo,
  ProjectGitSummary,
  ProjectPayload,
  Provider,
  ProviderPayload,
  ProviderTestResult,
  SearchHit,
  SessionDetail,
  SessionSummary,
  SSEEvent,
  UsageStats,
} from '../types';

async function readErrorDetail(res: Response, fallbackPrefix = 'HTTP'): Promise<string> {
  const fallback = `${fallbackPrefix} ${res.status}`;
  let raw = '';
  try {
    raw = await res.text();
  } catch {
    return fallback;
  }
  const trimmed = raw.trim();
  if (!trimmed) return fallback;
  try {
    const body = JSON.parse(trimmed);
    if (typeof body?.detail === 'string') return body.detail;
    if (body?.detail) return JSON.stringify(body.detail);
  } catch {
    // Non-JSON response (e.g., proxy HTML/plain text error)
  }
  return trimmed.length > 300 ? `${trimmed.slice(0, 300)}...` : trimmed;
}

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    ...init,
    headers: {
      'Content-Type': 'application/json',
      ...(init?.headers ?? {}),
    },
  });
  if (!res.ok) {
    throw new Error(await readErrorDetail(res));
  }
  if (res.status === 204) return undefined as T;
  return (await res.json()) as T;
}

export const api = {
  // Providers
  listProviders: () => requestJson<Provider[]>('/api/providers'),
  createProvider: (payload: ProviderPayload) =>
    requestJson<Provider>('/api/providers', { method: 'POST', body: JSON.stringify(payload) }),
  updateProvider: (id: string, payload: Partial<ProviderPayload>) =>
    requestJson<Provider>(`/api/providers/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteProvider: (id: string) =>
    requestJson<void>(`/api/providers/${id}`, { method: 'DELETE' }),
  testProvider: (id: string, model?: string) =>
    requestJson<ProviderTestResult>(`/api/providers/${id}/test`, {
      method: 'POST',
      body: JSON.stringify(model ? { model } : {}),
    }),
  fetchProviderModels: (id: string) =>
    requestJson<{ models: string[] }>(`/api/providers/${id}/fetch-models`, { method: 'POST' }),
  getCodexStatus: () => requestJson<CodexStatus>('/api/codex/status'),
  enableCodexProvider: () =>
    requestJson<Provider>('/api/codex/enable', { method: 'POST' }),

  // Projects
  listProjects: () => requestJson<Project[]>('/api/projects'),
  createProject: (payload: ProjectPayload) =>
    requestJson<Project>('/api/projects', { method: 'POST', body: JSON.stringify(payload) }),
  updateProject: (id: string, payload: Partial<ProjectPayload>) =>
    requestJson<Project>(`/api/projects/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteProject: (id: string) =>
    requestJson<void>(`/api/projects/${id}`, { method: 'DELETE' }),
  getProjectContext: (id: string) =>
    requestJson<ProjectContextInfo>(`/api/projects/${id}/context`),
  getProjectGit: (id: string) =>
    requestJson<ProjectGitSummary>(`/api/projects/${id}/git`),
  readProjectFile: (id: string, path: string) =>
    requestJson<{ path: string; name: string; language: string; content: string }>(
      `/api/projects/${id}/file?path=${encodeURIComponent(path)}`
    ),
  saveProjectFile: (id: string, path: string, content: string) =>
    requestJson<{ ok: boolean; path: string; bytes: number }>(`/api/projects/${id}/file`, {
      method: 'PUT',
      body: JSON.stringify({ path, content }),
    }),
  getProjectTree: (id: string) =>
    requestJson<{ workspace_path: string; tree: FileTreeNode[] }>(`/api/projects/${id}/tree`),
  getProjectFileDiff: (id: string, path: string, scope: 'all' | 'unstaged' | 'staged') =>
    requestJson<{ path: string; diff: string }>(
      `/api/projects/${id}/git/diff?path=${encodeURIComponent(path)}&scope=${scope}`
    ),
  runProjectGitAction: (
    id: string,
    payload: { action: 'stage' | 'unstage' | 'revert' | 'commit'; path?: string; message?: string }
  ) =>
    requestJson<{ ok: boolean; output: string }>(`/api/projects/${id}/git/action`, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  createProjectSkill: (
    id: string,
    payload: { name: string; description: string; instructions: string }
  ) =>
    requestJson<{ name: string; description: string; relative_path: string; content: string }>(
      `/api/projects/${id}/skills`,
      { method: 'POST', body: JSON.stringify(payload) }
    ),
  autoReviewProject: (id: string) =>
    requestJson<{
      ok?: boolean;
      status?: string;
      branch: string;
      model?: string;
      provider_name?: string;
      total_files?: number;
      reviewed_files: number;
      truncated?: boolean;
      error?: string | null;
      report_markdown: string;
    }>(
      `/api/projects/${id}/auto-review`,
      { method: 'POST' }
    ),
  openProjectIn: (id: string, target: 'vscode' | 'explorer' | 'terminal') =>
    requestJson<{ opened: boolean; target: string; path: string }>(`/api/projects/${id}/open-in`, {
      method: 'POST',
      body: JSON.stringify({ target }),
    }),

  // Presets / Custom GPTs
  listPresets: () => requestJson<Preset[]>('/api/presets'),
  createPreset: (payload: PresetPayload) =>
    requestJson<Preset>('/api/presets', { method: 'POST', body: JSON.stringify(payload) }),
  updatePreset: (id: string, payload: Partial<PresetPayload>) =>
    requestJson<Preset>(`/api/presets/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deletePreset: (id: string) =>
    requestJson<void>(`/api/presets/${id}`, { method: 'DELETE' }),

  // Attachments
  async uploadAttachment(
    file: File,
    scope?: { session_id?: string; project_id?: string; preset_id?: string }
  ): Promise<Attachment> {
    const form = new FormData();
    form.append('file', file);
    if (scope?.session_id) form.append('session_id', scope.session_id);
    if (scope?.project_id) form.append('project_id', scope.project_id);
    if (scope?.preset_id) form.append('preset_id', scope.preset_id);
    const res = await fetch('/api/attachments', { method: 'POST', body: form });
    if (!res.ok) throw new Error(await readErrorDetail(res, 'Upload failed'));
    return (await res.json()) as Attachment;
  },
  listAttachments: (params: { project_id?: string; preset_id?: string; session_id?: string }) => {
    const qs = new URLSearchParams();
    if (params.project_id) qs.set('project_id', params.project_id);
    if (params.preset_id) qs.set('preset_id', params.preset_id);
    if (params.session_id) qs.set('session_id', params.session_id);
    return requestJson<Attachment[]>(`/api/attachments?${qs.toString()}`);
  },
  deleteAttachment: (id: string) =>
    requestJson<void>(`/api/attachments/${id}`, { method: 'DELETE' }),

  // Sessions
  listSessions: (includeArchived = false) =>
    requestJson<SessionSummary[]>(`/api/sessions?include_archived=${includeArchived}`),
  searchSessions: (q: string) =>
    requestJson<SearchHit[]>(`/api/sessions/search?q=${encodeURIComponent(q)}`),
  createSession: (payload?: Partial<SessionSummary>) =>
    requestJson<SessionDetail>('/api/sessions', {
      method: 'POST',
      body: JSON.stringify(payload ?? {}),
    }),
  getSession: (id: string) => requestJson<SessionDetail>(`/api/sessions/${id}`),
  updateSession: (
    id: string,
    payload: Partial<
      Pick<
        SessionSummary,
        | 'title'
        | 'provider_id'
        | 'model'
        | 'system_prompt'
        | 'temperature'
        | 'project_id'
        | 'is_pinned'
        | 'is_archived'
        | 'active_leaf_id'
      >
    >
  ) =>
    requestJson<SessionSummary>(`/api/sessions/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
  deleteSession: (id: string) =>
    requestJson<void>(`/api/sessions/${id}`, { method: 'DELETE' }),
  archiveAllSessions: () =>
    requestJson<{ archived: number }>('/api/sessions/archive-all', { method: 'POST' }),
  deleteAllSessions: () => requestJson<void>('/api/sessions', { method: 'DELETE' }),
  forkSession: (id: string, upToMessageId?: string) =>
    requestJson<SessionDetail>(
      `/api/sessions/${id}/fork${upToMessageId ? `?up_to_message_id=${encodeURIComponent(upToMessageId)}` : ''}`,
      { method: 'POST' }
    ),
  updateSessionGoals: (id: string, goals: GoalItem[]) =>
    requestJson<SessionSummary>(`/api/sessions/${id}/goals`, {
      method: 'PUT',
      body: JSON.stringify({ goals }),
    }),
  compactSession: (id: string) =>
    requestJson<{ compacted: boolean; summary: string; message_count: number }>(
      `/api/sessions/${id}/compact`,
      { method: 'POST' }
    ),
  confirmTool: (sessionId: string, callId: string, approved: boolean) =>
    requestJson<{ resolved: boolean; approved: boolean }>(
      `/api/sessions/${sessionId}/tools/${callId}/confirm`,
      { method: 'POST', body: JSON.stringify({ approved }) }
    ),

  // Memories
  listMemories: (params?: { project_id?: string; scope?: 'all' | 'global' | 'project' }) => {
    const qs = new URLSearchParams();
    if (params?.project_id) qs.set('project_id', params.project_id);
    if (params?.scope) qs.set('scope', params.scope);
    const suffix = qs.toString() ? `?${qs.toString()}` : '';
    return requestJson<Memory[]>(`/api/memories${suffix}`);
  },
  createMemory: (payload: { content: string; category?: string; project_id?: string | null }) =>
    requestJson<Memory>('/api/memories', { method: 'POST', body: JSON.stringify(payload) }),
  updateMemory: (
    id: string,
    payload: Partial<Pick<Memory, 'content' | 'category' | 'is_enabled' | 'project_id'>>
  ) =>
    requestJson<Memory>(`/api/memories/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteMemory: (id: string) =>
    requestJson<void>(`/api/memories/${id}`, { method: 'DELETE' }),
  clearAllMemories: () => requestJson<void>('/api/memories', { method: 'DELETE' }),

  // Hooks
  listHooks: () => requestJson<{ hooks: HookConfig[] }>('/api/hooks'),
  saveHooks: (hooks: HookConfig[]) =>
    requestJson<{ hooks: HookConfig[] }>('/api/hooks', {
      method: 'PUT',
      body: JSON.stringify({ hooks }),
    }),

  // Automations
  listAutomations: () => requestJson<Automation[]>('/api/automations'),
  createAutomation: (payload: {
    name: string;
    prompt: string;
    project_id?: string | null;
    provider_id?: string | null;
    model?: string | null;
    interval_minutes?: number;
    enabled?: boolean;
  }) =>
    requestJson<Automation>('/api/automations', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  updateAutomation: (id: string, payload: Partial<Automation>) =>
    requestJson<Automation>(`/api/automations/${id}`, {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  deleteAutomation: (id: string) =>
    requestJson<void>(`/api/automations/${id}`, { method: 'DELETE' }),
  runAutomationNow: (id: string) =>
    requestJson<{
      automation_id: string;
      session_id: string;
      status: string;
      error: string | null;
      last_run_at: string;
    }>(`/api/automations/${id}/run`, { method: 'POST' }),

  // Plugins
  listPlugins: () => requestJson<Plugin[]>('/api/plugins'),
  listLocalTools: () =>
    requestJson<{ name: string; description: string }[]>('/api/plugins/local-tools'),
  createPlugin: (payload: PluginPayload) =>
    requestJson<Plugin>('/api/plugins', { method: 'POST', body: JSON.stringify(payload) }),
  updatePlugin: (id: string, payload: Partial<PluginPayload>) =>
    requestJson<Plugin>(`/api/plugins/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deletePlugin: (id: string) =>
    requestJson<void>(`/api/plugins/${id}`, { method: 'DELETE' }),
  inspectPlugin: (id: string) =>
    requestJson<{
      plugin_id: string;
      status?: { status: string; last_error: string | null; logs: string[] } | null;
      tools: { name: string; description: string; parameters?: Record<string, unknown> }[];
    }>(`/api/plugins/${id}/inspect`, { method: 'POST' }),
  getPluginStatus: (id: string) =>
    requestJson<{ status: string; last_error: string | null; logs: string[] }>(
      `/api/plugins/${id}/status`
    ),
  restartPlugin: (id: string) =>
    requestJson<{ status: string; last_error: string | null; logs: string[] }>(
      `/api/plugins/${id}/restart`,
      { method: 'POST' }
    ),
  reloadLocalTools: () =>
    requestJson<{ name: string; description: string }[]>('/api/plugins/local-tools/reload', {
      method: 'POST',
    }),
  fetchOpenAPIUrl: (url: string) =>
    requestJson<{ schema: Record<string, unknown> }>('/api/plugins/fetch-openapi', {
      method: 'POST',
      body: JSON.stringify({ url }),
    }),
  importMCPJson: (mcpServers: Record<string, unknown>) =>
    requestJson<{ imported: number; ids: string[] }>('/api/plugins/import-mcp-json', {
      method: 'POST',
      body: JSON.stringify({ mcpServers }),
    }),
  testPluginTool: (id: string, tool_name: string, args: Record<string, unknown>) =>
    requestJson<{ tool_name: string; output: string }>(`/api/plugins/${id}/test-tool`, {
      method: 'POST',
      body: JSON.stringify({ tool_name, arguments: args }),
    }),

  // Built-in Right-Side Browser
  fetchBrowserPage: (url: string) =>
    requestJson<BrowserPageData>(`/api/browser/fetch?url=${encodeURIComponent(url)}`),

  // Settings, Stats & Media
  getSettings: () => requestJson<Record<string, unknown>>('/api/settings'),
  updateSettings: (payload: Record<string, unknown>) =>
    requestJson<Record<string, unknown>>('/api/settings', {
      method: 'PUT',
      body: JSON.stringify(payload),
    }),
  getUsageStats: () => requestJson<UsageStats>('/api/stats/usage'),
  getStorageSummary: () =>
    requestJson<{
      db_bytes: number;
      uploads_bytes: number;
      sandboxes_bytes: number;
      total_bytes: number;
      total_sessions: number;
      archived_count: number;
    }>('/api/storage/summary'),
  cleanupStorage: (archivedOnly = true) =>
    requestJson<{ deleted_sessions: number }>('/api/storage/cleanup', {
      method: 'POST',
      body: JSON.stringify({ archived_only: archivedOnly }),
    }),
  getWorkspaceAgentsMd: () =>
    requestJson<{ path: string; exists: boolean; content: string }>('/api/workspace/agents-md'),
  saveWorkspaceAgentsMd: (content: string) =>
    requestJson<{ path: string; exists: boolean; content: string }>('/api/workspace/agents-md', {
      method: 'PUT',
      body: JSON.stringify({ content }),
    }),
  runCanvasPython: (code: string, sessionId?: string) =>
    requestJson<{
      exit_code?: number;
      stdout?: string;
      stderr?: string;
      images?: { filename: string; url: string }[];
      files?: { filename: string; url: string }[];
      error?: string;
    }>('/api/workspace/run-python', {
      method: 'POST',
      body: JSON.stringify({ code, session_id: sessionId }),
    }),
  exportWorkspace: () => requestJson<Record<string, unknown>>('/api/export/workspace'),
  importWorkspace: (payload: Record<string, unknown>) =>
    requestJson<Record<string, number>>('/api/import/workspace', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  listMediaLibrary: () => requestJson<LibraryItem[]>('/api/media/library'),
  generateImage: (payload: { prompt: string; provider_id: string; model?: string; size?: string }) =>
    requestJson<{ url: string; revised_prompt?: string }>('/api/media/images', {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  async exportDocx(title: string, markdown: string): Promise<Blob> {
    const res = await fetch('/api/media/export-docx', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ title, markdown }),
    });
    if (!res.ok) throw new Error(await readErrorDetail(res, 'DOCX export failed'));
    return await res.blob();
  },

  // SSE Chat
  async streamChat(
    sessionId: string,
    payload: ChatRequestPayload,
    onEvent: (event: SSEEvent) => void,
    signal?: AbortSignal
  ): Promise<void> {
    const res = await fetch(`/api/sessions/${sessionId}/chat`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal,
    });

    if (!res.ok) {
      throw new Error(await readErrorDetail(res));
    }

    if (!res.body) throw new Error('ReadableStream not supported');

    const reader = res.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    try {
      while (true) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });

        const frames = buffer.split(/\r?\n\r?\n/);
        buffer = frames.pop() ?? '';

        for (const frame of frames) {
          for (const line of frame.split(/\r?\n/)) {
            const trimmed = line.trim();
            if (!trimmed.startsWith('data:')) continue;
            const jsonStr = trimmed.slice(5).trim();
            if (!jsonStr) continue;
            try {
              onEvent(JSON.parse(jsonStr) as SSEEvent);
            } catch {
              // ignore malformed frame
            }
          }
        }
      }
      if (buffer.trim()) {
        for (const line of buffer.split(/\r?\n/)) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const jsonStr = trimmed.slice(5).trim();
          if (!jsonStr) continue;
          try {
            onEvent(JSON.parse(jsonStr) as SSEEvent);
          } catch {
            // ignore trailing malformed frame
          }
        }
      }
    } finally {
      reader.releaseLock();
    }
  },
};
