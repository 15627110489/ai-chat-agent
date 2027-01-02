import { create } from 'zustand';
import type { MentionItem } from './logic';

interface MentionsState {
  mentions: MentionItem[];
  addMention: (item: MentionItem) => void;
  removeMention: (id: string) => void;
  clearMentions: () => void;
}

export const useMentionsStore = create<MentionsState>((set) => ({
  mentions: [],
  addMention: (item) =>
    set((state) => ({
      mentions: state.mentions.some((m) => m.id === item.id)
        ? state.mentions
        : [...state.mentions, item],
    })),
  removeMention: (id) =>
    set((state) => ({ mentions: state.mentions.filter((m) => m.id !== id) })),
  clearMentions: () => set({ mentions: [] }),
}));
