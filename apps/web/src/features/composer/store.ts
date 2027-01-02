import type { ProviderModelOption, ReasoningTier } from '@app/contracts';
import { create } from 'zustand';
import { apiClient } from '../../core/api/client';
import { stepReasoningTier } from './logic';

interface ComposerState {
  reasoningTier: ReasoningTier;
  temporaryChat: boolean;
  selectedModel: string | null;
  availableModels: ProviderModelOption[];
  setReasoningTier: (tier: ReasoningTier) => void;
  stepTier: (delta: -1 | 1) => void;
  toggleTemporaryChat: () => void;
  setTemporaryChat: (enabled: boolean) => void;
  setSelectedModel: (modelId: string | null) => void;
  loadModels: () => Promise<void>;
  reset: () => void;
}

const INITIAL_STATE = {
  reasoningTier: 'instant' as ReasoningTier,
  temporaryChat: false,
  selectedModel: null as string | null,
  availableModels: [] as ProviderModelOption[],
};

export const useComposerStore = create<ComposerState>((set, get) => ({
  ...INITIAL_STATE,
  setReasoningTier: (reasoningTier) => set({ reasoningTier }),
  stepTier: (delta) => set((state) => ({ reasoningTier: stepReasoningTier(state.reasoningTier, delta) })),
  toggleTemporaryChat: () => set((state) => ({ temporaryChat: !state.temporaryChat })),
  setTemporaryChat: (temporaryChat) => set({ temporaryChat }),
  setSelectedModel: (selectedModel) => set({ selectedModel }),
  loadModels: async () => {
    try {
      const res = await apiClient.listProviderModels();
      const current = get().selectedModel;
      const keepCurrent = current && res.models.some((m) => m.id === current);
      set({
        availableModels: res.models,
        selectedModel: keepCurrent ? current : res.default_model,
      });
    } catch {
      // Keep existing local state gracefully if offline.
    }
  },
  reset: () => set(INITIAL_STATE),
}));
