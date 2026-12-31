import { create } from 'zustand';
import { api } from '../api/client';
import type {
  CanvasArtifact,
  CitationSource,
  Memory,
  Plugin,
  Preset,
  Project,
  Provider,
  RightPanelTab,
  SessionDetail,
  SessionSummary,
} from '../types';

export type ModalKind =
  | null
  | 'providers'
  | 'presets'
  | 'projects'
  | 'memories'
  | 'plugins'
  | 'automations'
  | 'settings'
  | 'command';

export type ApprovalMode = 'ask' | 'auto' | 'read_only';
export type ReasoningEffort = 'low' | 'medium' | 'high';
export type AccentColor = 'default' | 'blue' | 'green' | 'yellow' | 'pink' | 'orange';
export type ProductMode = 'codex' | 'chatgpt';

const ACCENT_HEX: Record<AccentColor, { bg: string; fg: string } | null> = {
  default: null,
  blue: { bg: '#2563eb', fg: '#ffffff' },
  green: { bg: '#059669', fg: '#ffffff' },
  yellow: { bg: '#ca8a04', fg: '#ffffff' },
  pink: { bg: '#db2777', fg: '#ffffff' },
  orange: { bg: '#ea580c', fg: '#ffffff' },
};

function applyAccentColor(accent: AccentColor) {
  const pair = ACCENT_HEX[accent];
  if (pair) {
    document.documentElement.style.setProperty('--accent-bg', pair.bg);
    document.documentElement.style.setProperty('--accent-fg', pair.fg);
  } else {
    document.documentElement.style.removeProperty('--accent-bg');
    document.documentElement.style.removeProperty('--accent-fg');
  }
}

interface AppState {
  providers: Provider[];
  presets: Preset[];
  projects: Project[];
  sessions: SessionSummary[];
  activeSession: SessionDetail | null;
  activePresetId: string | null;
  memories: Memory[];
  plugins: Plugin[];
  settings: Record<string, unknown>;

  sidebarOpen: boolean;
  rightRailOpen: boolean;
  summaryCardOpen: boolean;
  showArchived: boolean;
  activeProjectFilter: string | null;
  theme: 'dark' | 'light';
  accentColor: AccentColor;
  activeModal: ModalKind;
  canvasArtifact: CanvasArtifact | null;
  rightTabs: RightPanelTab[];
  activeRightTabId: string | null;
  enabledTools: string[];
  isTemporaryChat: boolean;
  approvalMode: ApprovalMode;
  reasoningEffort: ReasoningEffort;
  productMode: ProductMode;

  setSidebarOpen: (open: boolean) => void;
  setRightRailOpen: (open: boolean) => void;
  setSummaryCardOpen: (open: boolean) => void;
  toggleRightPanel: () => void;
  setShowArchived: (show: boolean) => void;
  setActiveProjectFilter: (projectId: string | null) => void;
  setTheme: (theme: 'dark' | 'light') => void;
  setAccentColor: (accent: AccentColor) => void;
  setActiveModal: (modal: ModalKind) => void;
  setCanvasArtifact: (artifact: CanvasArtifact | null) => void;
  openBrowserTab: (url?: string, title?: string) => void;
  openNewTab: () => void;
  openOutputTab: (artifact: CanvasArtifact) => void;
  openSourcesTab: (sources: CitationSource[]) => void;
  openSpecialTab: (kind: 'changes' | 'files' | 'terminal') => void;
  setActiveRightTab: (id: string | null) => void;
  updateRightTab: (id: string, patch: Partial<RightPanelTab>) => void;
  closeRightTab: (id: string) => void;
  clearRightTabs: () => void;
  toggleTool: (toolKey: string) => void;
  setEnabledTools: (tools: string[]) => void;
  setTemporaryChat: (temp: boolean) => void;
  setApprovalMode: (mode: ApprovalMode) => void;
  setReasoningEffort: (effort: ReasoningEffort) => void;
  setProductMode: (mode: ProductMode) => void;
  setActiveSession: (session: SessionDetail | null) => void;
  setActivePresetId: (id: string | null) => void;

  refreshProviders: () => Promise<Provider[]>;
  refreshPresets: () => Promise<Preset[]>;
  refreshProjects: () => Promise<Project[]>;
  refreshSessions: (includeArchived?: boolean) => Promise<SessionSummary[]>;
  refreshMemories: () => Promise<Memory[]>;
  refreshPlugins: () => Promise<Plugin[]>;
  refreshSettings: () => Promise<void>;
  loadSession: (id: string) => Promise<SessionDetail>;
}

export const useAppStore = create<AppState>((set, get) => ({
  providers: [],
  presets: [],
  projects: [],
  sessions: [],
  activeSession: null,
  activePresetId: null,
  memories: [],
  plugins: [],
  settings: {},

  sidebarOpen: true,
  rightRailOpen: false,
  summaryCardOpen: false,
  showArchived: false,
  activeProjectFilter: null,
  theme: (localStorage.getItem('ai_chat_theme') as 'dark' | 'light') || 'light',
  accentColor: (localStorage.getItem('ai_chat_accent') as AccentColor) || 'default',
  activeModal: null,
  canvasArtifact: null,
  rightTabs: [],
  activeRightTabId: null,
  enabledTools: [],
  isTemporaryChat: false,
  approvalMode: (localStorage.getItem('ai_chat_approval_mode') as ApprovalMode) || 'ask',
  reasoningEffort: (localStorage.getItem('ai_chat_reasoning_effort') as ReasoningEffort) || 'high',
  productMode: (localStorage.getItem('ai_chat_product_mode') as ProductMode) || 'codex',

  setSidebarOpen: (open) => set({ sidebarOpen: open }),
  setRightRailOpen: (open) => set({ rightRailOpen: open }),
  setSummaryCardOpen: (open) => set({ summaryCardOpen: open }),
  toggleRightPanel: () => {
    const { rightRailOpen, rightTabs } = get();
    if (rightRailOpen && rightTabs.length > 0) {
      set({ rightRailOpen: false });
    } else if (rightTabs.length === 0) {
      get().openNewTab();
    } else {
      set({ rightRailOpen: true });
    }
  },
  setShowArchived: (show) => {
    set({ showArchived: show });
    get().refreshSessions(show);
  },
  setActiveProjectFilter: (projectId) => set({ activeProjectFilter: projectId }),
  setTheme: (theme) => {
    localStorage.setItem('ai_chat_theme', theme);
    document.documentElement.dataset.theme = theme;
    set((s) => ({ theme, settings: { ...s.settings, theme } }));
    api.updateSettings({ theme }).catch(() => {});
  },
  setAccentColor: (accentColor) => {
    localStorage.setItem('ai_chat_accent', accentColor);
    applyAccentColor(accentColor);
    set((s) => ({ accentColor, settings: { ...s.settings, accent_color: accentColor } }));
    api.updateSettings({ accent_color: accentColor }).catch(() => {});
  },
  setActiveModal: (modal) => set({ activeModal: modal }),
  setCanvasArtifact: (artifact) => {
    if (artifact) {
      get().openOutputTab(artifact);
    } else {
      const { rightTabs, activeRightTabId } = get();
      const active = rightTabs.find((t) => t.id === activeRightTabId);
      if (active && active.kind === 'output') {
        get().closeRightTab(active.id);
      } else {
        set({ canvasArtifact: null });
      }
    }
  },
  openBrowserTab: (url = '', title) => {
    const cleanUrl = url.trim();
    const { rightTabs } = get();
    if (cleanUrl) {
      const existing = rightTabs.find((t) => t.kind === 'browser' && t.url === cleanUrl);
      if (existing) {
        set({ activeRightTabId: existing.id, rightRailOpen: true });
        return;
      }
    }
    let label = title?.trim() || '';
    if (!label && cleanUrl) {
      try {
        label = new URL(cleanUrl).hostname.replace(/^www\./, '') || cleanUrl;
      } catch {
        label = cleanUrl;
      }
    }
    if (!label) label = 'Browser';
    const id = `browser-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tab: RightPanelTab = { id, kind: 'browser', title: label, url: cleanUrl };
    set({
      rightTabs: [...rightTabs, tab],
      activeRightTabId: id,
      rightRailOpen: true,
    });
  },
  openOutputTab: (artifact) => {
    const { rightTabs } = get();
    const existing = rightTabs.find(
      (t) =>
        t.kind === 'output' &&
        ((artifact.filePath && t.artifact.filePath === artifact.filePath) ||
          (!artifact.filePath && t.artifact.title === artifact.title))
    );
    if (existing) {
      const updated = rightTabs.map((t) =>
        t.id === existing.id && t.kind === 'output'
          ? { ...t, title: artifact.title, artifact }
          : t
      );
      set({
        rightTabs: updated,
        activeRightTabId: existing.id,
        canvasArtifact: artifact,
        rightRailOpen: true,
      });
      return;
    }
    const id = `output-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    const tab: RightPanelTab = { id, kind: 'output', title: artifact.title || 'Output', artifact };
    set({
      rightTabs: [...rightTabs, tab],
      activeRightTabId: id,
      canvasArtifact: artifact,
      rightRailOpen: true,
    });
  },
  openSourcesTab: (sources) => {
    const { rightTabs } = get();
    const existing = rightTabs.find((t) => t.kind === 'sources');
    if (existing) {
      const updated = rightTabs.map((t) =>
        t.id === existing.id && t.kind === 'sources' ? { ...t, sources } : t
      );
      set({ rightTabs: updated, activeRightTabId: existing.id, rightRailOpen: true });
      return;
    }
    const id = `sources-${Date.now()}`;
    set({
      rightTabs: [...rightTabs, { id, kind: 'sources', title: 'Sources', sources }],
      activeRightTabId: id,
      rightRailOpen: true,
    });
  },
  openNewTab: () => {
    const { rightTabs } = get();
    const existing = rightTabs.find((t) => t.kind === 'new_tab');
    if (existing) {
      set({ activeRightTabId: existing.id, rightRailOpen: true });
      return;
    }
    const id = `new_tab-${Date.now()}`;
    set({
      rightTabs: [...rightTabs, { id, kind: 'new_tab', title: '新标签页' }],
      activeRightTabId: id,
      rightRailOpen: true,
    });
  },
  openSpecialTab: (kind) => {
    const { rightTabs } = get();
    const existing = rightTabs.find((t) => t.kind === kind);
    if (existing) {
      set({ activeRightTabId: existing.id, rightRailOpen: true });
      return;
    }
    const id = `${kind}-${Date.now()}`;
    const title = kind === 'changes' ? '变更' : kind === 'files' ? '文件' : '终端';
    set({
      rightTabs: [...rightTabs, { id, kind, title }],
      activeRightTabId: id,
      rightRailOpen: true,
    });
  },
  setActiveRightTab: (id) => {
    const found = id ? get().rightTabs.find((t) => t.id === id) : undefined;
    set({
      activeRightTabId: id,
      canvasArtifact: found && found.kind === 'output' ? found.artifact : null,
    });
  },
  updateRightTab: (id, patch) => {
    const updated = get().rightTabs.map((t) =>
      t.id === id ? ({ ...t, ...patch } as RightPanelTab) : t
    );
    const active = updated.find((t) => t.id === get().activeRightTabId);
    set({
      rightTabs: updated,
      canvasArtifact: active && active.kind === 'output' ? active.artifact : get().canvasArtifact,
    });
  },
  closeRightTab: (id) => {
    const { rightTabs, activeRightTabId } = get();
    const idx = rightTabs.findIndex((t) => t.id === id);
    if (idx === -1) return;
    const nextTabs = rightTabs.filter((t) => t.id !== id);
    let nextActiveId = activeRightTabId;
    if (activeRightTabId === id) {
      const neighbor = nextTabs[Math.min(idx, nextTabs.length - 1)];
      nextActiveId = neighbor ? neighbor.id : null;
    }
    const nextActive = nextActiveId ? nextTabs.find((t) => t.id === nextActiveId) : undefined;
    set({
      rightTabs: nextTabs,
      rightRailOpen: nextTabs.length > 0,
      activeRightTabId: nextActiveId,
      canvasArtifact: nextActive && nextActive.kind === 'output' ? nextActive.artifact : null,
    });
  },
  clearRightTabs: () => set({ rightTabs: [], rightRailOpen: false, activeRightTabId: null, canvasArtifact: null }),
  toggleTool: (toolKey) =>
    set((s) => ({
      enabledTools: s.enabledTools.includes(toolKey)
        ? s.enabledTools.filter((k) => k !== toolKey)
        : [...s.enabledTools, toolKey],
    })),
  setEnabledTools: (tools) => set({ enabledTools: tools }),
  setTemporaryChat: (temp) => set({ isTemporaryChat: temp }),
  setApprovalMode: (mode) => {
    localStorage.setItem('ai_chat_approval_mode', mode);
    set((s) => ({ approvalMode: mode, settings: { ...s.settings, approval_mode: mode } }));
    api.updateSettings({ approval_mode: mode }).catch(() => {});
  },
  setReasoningEffort: (effort) => {
    localStorage.setItem('ai_chat_reasoning_effort', effort);
    set((s) => ({ reasoningEffort: effort, settings: { ...s.settings, reasoning_effort: effort } }));
    api.updateSettings({ reasoning_effort: effort }).catch(() => {});
  },
  setProductMode: (productMode) => {
    localStorage.setItem('ai_chat_product_mode', productMode);
    set({ productMode });
  },
  setActiveSession: (session) => set({ activeSession: session }),
  setActivePresetId: (id) => set({ activePresetId: id }),

  refreshProviders: async () => {
    const list = await api.listProviders();
    set({ providers: list });
    return list;
  },
  refreshPresets: async () => {
    const list = await api.listPresets();
    set({ presets: list });
    return list;
  },
  refreshProjects: async () => {
    const list = await api.listProjects();
    set({ projects: list });
    return list;
  },
  refreshSessions: async (includeArchived) => {
    const inc = includeArchived ?? get().showArchived;
    const list = await api.listSessions(inc);
    set({ sessions: list });
    return list;
  },
  refreshMemories: async () => {
    const list = await api.listMemories();
    set({ memories: list });
    return list;
  },
  refreshPlugins: async () => {
    const list = await api.listPlugins();
    set({ plugins: list });
    return list;
  },
  refreshSettings: async () => {
    const settings = await api.getSettings();
    const patch: Partial<AppState> = { settings };
    if (settings.theme === 'light' || settings.theme === 'dark') {
      localStorage.setItem('ai_chat_theme', settings.theme);
      document.documentElement.dataset.theme = settings.theme;
      patch.theme = settings.theme;
    }
    if (
      typeof settings.accent_color === 'string' &&
      settings.accent_color in ACCENT_HEX
    ) {
      const ac = settings.accent_color as AccentColor;
      localStorage.setItem('ai_chat_accent', ac);
      applyAccentColor(ac);
      patch.accentColor = ac;
    } else {
      applyAccentColor(get().accentColor);
    }
    if (
      settings.approval_mode === 'ask' ||
      settings.approval_mode === 'auto' ||
      settings.approval_mode === 'read_only'
    ) {
      localStorage.setItem('ai_chat_approval_mode', settings.approval_mode);
      patch.approvalMode = settings.approval_mode;
    }
    if (
      settings.reasoning_effort === 'low' ||
      settings.reasoning_effort === 'medium' ||
      settings.reasoning_effort === 'high'
    ) {
      localStorage.setItem('ai_chat_reasoning_effort', settings.reasoning_effort);
      patch.reasoningEffort = settings.reasoning_effort;
    }
    set(patch);
  },
  loadSession: async (id) => {
    const detail = await api.getSession(id);
    set({ activeSession: detail });
    return detail;
  },
}));
