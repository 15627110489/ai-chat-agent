import type { ReasoningTier } from '@app/contracts';
import { create } from 'zustand';
import { stepReasoningTier } from './logic';

interface ComposerState {
  reasoningTier: ReasoningTier;
  temporaryChat: boolean;
  setReasoningTier: (tier: ReasoningTier) => void;
  stepTier: (delta: -1 | 1) => void;
  toggleTemporaryChat: () => void;
  setTemporaryChat: (enabled: boolean) => void;
  reset: () => void;
}

const INITIAL_STATE = {
  reasoningTier: 'instant' as ReasoningTier,
  temporaryChat: false,
};

export const useComposerStore = create<ComposerState>((set) => ({
  ...INITIAL_STATE,
  setReasoningTier: (reasoningTier) => set({ reasoningTier }),
  stepTier: (delta) => set((state) => ({ reasoningTier: stepReasoningTier(state.reasoningTier, delta) })),
  toggleTemporaryChat: () => set((state) => ({ temporaryChat: !state.temporaryChat })),
  setTemporaryChat: (temporaryChat) => set({ temporaryChat }),
  reset: () => set(INITIAL_STATE),
}));
