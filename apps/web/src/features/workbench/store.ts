import { create } from 'zustand';

export type WorkbenchPanelKind = 'launcher' | 'browser' | 'terminal' | 'files' | 'editor';
export type WorkbenchSplitMode = 'single' | 'horizontal' | 'vertical';

export interface WorkbenchTab {
  id: string;
  kind: WorkbenchPanelKind;
  title: string;
}

const KIND_TITLES: Record<WorkbenchPanelKind, string> = {
  launcher: '新建',
  browser: '浏览器',
  terminal: '终端',
  files: '文件',
  editor: '编辑器',
};

let seq = 1;

interface WorkbenchState {
  open: boolean;
  widthPx: number;
  maximized: boolean;
  splitMode: WorkbenchSplitMode;
  tabs: WorkbenchTab[];
  activeTabId: string | null;
  secondaryTabId: string | null;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  setWidthPx: (widthPx: number) => void;
  toggleMaximized: () => void;
  setSplitMode: (mode: WorkbenchSplitMode) => void;
  openTab: (kind: WorkbenchPanelKind) => string;
  selectTab: (id: string) => void;
  closeTab: (id: string) => void;
  reset: () => void;
}

export function isAllowedBrowserPreviewUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') return true;
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}

export const useWorkbenchStore = create<WorkbenchState>((set, get) => ({
  open: false,
  widthPx: 460,
  maximized: false,
  splitMode: 'single',
  tabs: [],
  activeTabId: null,
  secondaryTabId: null,

  setOpen: (open) => set({ open }),
  toggleOpen: () => set((state) => ({ open: !state.open })),
  setWidthPx: (widthPx) => set({ widthPx: Math.max(360, Math.min(960, widthPx)) }),
  toggleMaximized: () => set((state) => ({ maximized: !state.maximized })),
  setSplitMode: (splitMode) => {
    const { tabs, activeTabId, secondaryTabId } = get();
    if (splitMode === 'single') {
      set({ splitMode, secondaryTabId: null });
      return;
    }
    const fallbackSecond =
      secondaryTabId && tabs.some((t) => t.id === secondaryTabId)
        ? secondaryTabId
        : tabs.find((t) => t.id !== activeTabId)?.id ?? null;
    if (!fallbackSecond) {
      const id = `wb_${seq++}`;
      const launcherTab: WorkbenchTab = { id, kind: 'launcher', title: KIND_TITLES.launcher };
      set({ splitMode, tabs: [...tabs, launcherTab], secondaryTabId: id });
      return;
    }
    set({ splitMode, secondaryTabId: fallbackSecond });
  },

  openTab: (kind) => {
    const { tabs } = get();
    if (kind === 'editor' || kind === 'files') {
      const existing = tabs.find((t) => t.kind === kind);
      if (existing) {
        set({ open: true, activeTabId: existing.id });
        return existing.id;
      }
    }
    const id = `wb_${seq++}`;
    const tab: WorkbenchTab = { id, kind, title: KIND_TITLES[kind] };
    set({
      open: true,
      tabs: [...tabs, tab],
      activeTabId: id,
    });
    return id;
  },

  selectTab: (id) => set({ activeTabId: id, open: true }),

  closeTab: (id) => {
    const { tabs, activeTabId, secondaryTabId, splitMode } = get();
    const nextTabs = tabs.filter((t) => t.id !== id);
    const nextActive = activeTabId === id ? (nextTabs[0]?.id ?? null) : activeTabId;
    const nextSecond = secondaryTabId === id ? (nextTabs.find((t) => t.id !== nextActive)?.id ?? null) : secondaryTabId;
    set({
      tabs: nextTabs,
      activeTabId: nextActive,
      secondaryTabId: nextSecond,
      splitMode: nextSecond ? splitMode : 'single',
    });
  },

  reset: () =>
    set({
      open: false,
      widthPx: 460,
      maximized: false,
      splitMode: 'single',
      tabs: [],
      activeTabId: null,
      secondaryTabId: null,
    }),
}));
