import { create } from 'zustand';

interface NavHistoryState {
  stack: string[];
  index: number;
  push: (sessionId: string) => void;
  back: () => string | null;
  forward: () => string | null;
  reset: () => void;
}

export function canGoBack(stack: string[], index: number): boolean {
  return stack.length > 0 && index > 0;
}

export function canGoForward(stack: string[], index: number): boolean {
  return stack.length > 0 && index < stack.length - 1;
}

export const useNavHistoryStore = create<NavHistoryState>((set, get) => ({
  stack: [],
  index: -1,

  push: (sessionId) => {
    const { stack, index } = get();
    if (!sessionId) return;
    if (stack[index] === sessionId) return;
    const nextStack = [...stack.slice(0, index + 1), sessionId].slice(-50);
    set({ stack: nextStack, index: nextStack.length - 1 });
  },

  back: () => {
    const { stack, index } = get();
    if (!canGoBack(stack, index)) return null;
    const nextIndex = index - 1;
    set({ index: nextIndex });
    return stack[nextIndex] ?? null;
  },

  forward: () => {
    const { stack, index } = get();
    if (!canGoForward(stack, index)) return null;
    const nextIndex = index + 1;
    set({ index: nextIndex });
    return stack[nextIndex] ?? null;
  },

  reset: () => set({ stack: [], index: -1 }),
}));
