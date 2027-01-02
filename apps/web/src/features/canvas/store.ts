import type { CanvasViewMode } from '@app/contracts';
import { create } from 'zustand';
import { RAIL_DEFAULT_WIDTH_PX } from './diff';

export interface CanvasDoc {
  artifactId: string;
  title: string;
  language: string;
  operation: 'create' | 'replace' | 'patch';
  originalContent: string;
  content: string;
}

interface CanvasState {
  open: boolean;
  widthPx: number;
  viewMode: CanvasViewMode;
  activeTab: string;
  documents: Record<string, CanvasDoc>;
  activeArtifactId: string | null;
  openArtifact: (artifact: {
    artifactId: string;
    title: string;
    language: string;
    operation: 'create' | 'replace' | 'patch';
    content: string;
  }) => void;
  updateDraftContent: (artifactId: string, content: string) => void;
  setViewMode: (mode: CanvasViewMode) => void;
  setActiveTab: (tab: string) => void;
  setWidthPx: (widthPx: number) => void;
  setOpen: (open: boolean) => void;
  toggleOpen: () => void;
  reset: () => void;
}

const INITIAL_STATE = {
  open: false,
  widthPx: RAIL_DEFAULT_WIDTH_PX,
  viewMode: 'preview' as CanvasViewMode,
  activeTab: 'canvas',
  documents: {} as Record<string, CanvasDoc>,
  activeArtifactId: null as string | null,
};

export const useCanvasStore = create<CanvasState>((set) => ({
  ...INITIAL_STATE,
  openArtifact: (artifact) =>
    set((state) => {
      const existing = state.documents[artifact.artifactId];
      const originalContent = existing ? existing.content : '';
      return {
        open: true,
        activeTab: 'canvas',
        activeArtifactId: artifact.artifactId,
        documents: {
          ...state.documents,
          [artifact.artifactId]: {
            artifactId: artifact.artifactId,
            title: artifact.title,
            language: artifact.language,
            operation: artifact.operation,
            originalContent,
            content: artifact.content,
          },
        },
      };
    }),
  updateDraftContent: (artifactId, content) =>
    set((state) => {
      const existing = state.documents[artifactId];
      if (!existing) {
        return state;
      }
      return {
        documents: {
          ...state.documents,
          [artifactId]: { ...existing, content },
        },
      };
    }),
  setViewMode: (viewMode) => set({ viewMode }),
  setActiveTab: (activeTab) => set({ activeTab }),
  setWidthPx: (widthPx) => set({ widthPx }),
  setOpen: (open) => set({ open }),
  toggleOpen: () => set((state) => ({ open: !state.open })),
  reset: () => set(INITIAL_STATE),
}));
