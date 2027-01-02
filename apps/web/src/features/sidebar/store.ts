import type { SidebarMode } from '@app/contracts';
import { create } from 'zustand';

interface SidebarState {
  mode: SidebarMode;
  collapsed: boolean;
  searchOpen: boolean;
  searchQuery: string;
  projectsExpanded: boolean;
  setMode: (mode: SidebarMode) => void;
  toggleCollapsed: () => void;
  setCollapsed: (collapsed: boolean) => void;
  toggleSearch: () => void;
  setSearchQuery: (query: string) => void;
  toggleProjectsExpanded: () => void;
  reset: () => void;
}

const INITIAL_STATE = {
  mode: 'chatgpt' as SidebarMode,
  collapsed: false,
  searchOpen: false,
  searchQuery: '',
  projectsExpanded: true,
};

export const useSidebarStore = create<SidebarState>((set) => ({
  ...INITIAL_STATE,
  setMode: (mode) => set({ mode }),
  toggleCollapsed: () => set((state) => ({ collapsed: !state.collapsed })),
  setCollapsed: (collapsed) => set({ collapsed }),
  toggleSearch: () =>
    set((state) => ({
      searchOpen: !state.searchOpen,
      searchQuery: state.searchOpen ? '' : state.searchQuery,
    })),
  setSearchQuery: (searchQuery) => set({ searchQuery }),
  toggleProjectsExpanded: () =>
    set((state) => ({ projectsExpanded: !state.projectsExpanded })),
  reset: () => set(INITIAL_STATE),
}));
