import type { SlashToolId } from '@app/contracts';
import { create } from 'zustand';

interface SlashToolsState {
  selectedTools: SlashToolId[];
  manualOpen: boolean;
  highlightedIndex: number;
  addTool: (id: SlashToolId) => void;
  removeTool: (id: SlashToolId) => void;
  clearTools: () => void;
  setManualOpen: (open: boolean) => void;
  toggleManualOpen: () => void;
  setHighlightedIndex: (index: number) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  selectedTools: [] as SlashToolId[],
  manualOpen: false,
  highlightedIndex: 0,
};

export const useSlashToolsStore = create<SlashToolsState>((set) => ({
  ...INITIAL_STATE,
  addTool: (id) =>
    set((state) => ({
      selectedTools: state.selectedTools.includes(id)
        ? state.selectedTools
        : [...state.selectedTools, id],
      manualOpen: false,
      highlightedIndex: 0,
    })),
  removeTool: (id) =>
    set((state) => ({
      selectedTools: state.selectedTools.filter((item) => item !== id),
    })),
  clearTools: () => set({ selectedTools: [] }),
  setManualOpen: (manualOpen) => set({ manualOpen, highlightedIndex: 0 }),
  toggleManualOpen: () =>
    set((state) => ({ manualOpen: !state.manualOpen, highlightedIndex: 0 })),
  setHighlightedIndex: (highlightedIndex) => set({ highlightedIndex }),
  reset: () => set(INITIAL_STATE),
}));
