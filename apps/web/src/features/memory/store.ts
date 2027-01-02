import type { Memory, MemoryCategory, MemoryCreate, MemoryUpdate } from '@app/contracts';
import { create } from 'zustand';
import { memoryApi } from './api';

export const MEMORY_CATEGORY_LABELS: Record<MemoryCategory, string> = {
  preference: '偏好',
  fact: '事实',
  constraint: '约束',
  workflow: '工作流',
};

interface MemoryState {
  memories: Memory[];
  loading: boolean;
  error: string | null;
  loadMemories: () => Promise<Memory[]>;
  createMemory: (input: MemoryCreate) => Promise<Memory>;
  updateMemory: (id: string, input: MemoryUpdate) => Promise<Memory>;
  deleteMemory: (id: string) => Promise<void>;
}

export function countPinnedMemories(memories: Memory[]): number {
  return memories.filter((item) => item.is_pinned).length;
}

export const useMemoryStore = create<MemoryState>((set, get) => ({
  memories: [],
  loading: false,
  error: null,

  loadMemories: async () => {
    set({ loading: true, error: null });
    try {
      const list = await memoryApi.list();
      set({ memories: list, loading: false });
      return list;
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : '加载记忆失败',
      });
      return [];
    }
  },

  createMemory: async (input) => {
    const created = await memoryApi.create(input);
    set({ memories: [created, ...get().memories], error: null });
    return created;
  },

  updateMemory: async (id, input) => {
    const updated = await memoryApi.update(id, input);
    set({
      memories: get().memories.map((item) => (item.id === id ? updated : item)),
      error: null,
    });
    return updated;
  },

  deleteMemory: async (id) => {
    await memoryApi.remove(id);
    set({
      memories: get().memories.filter((item) => item.id !== id),
      error: null,
    });
  },
}));
