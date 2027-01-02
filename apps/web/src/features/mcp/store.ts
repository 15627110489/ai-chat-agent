import type {
  McpProbeResult,
  McpServer,
  McpServerCreate,
  McpServerUpdate,
  ToolApprovalDecision,
} from '@app/contracts';
import { create } from 'zustand';
import { mcpApi } from './api';

interface McpState {
  servers: McpServer[];
  probeResults: Record<string, McpProbeResult>;
  approvals: Record<string, ToolApprovalDecision>;
  loading: boolean;
  error: string | null;
  loadServers: () => Promise<McpServer[]>;
  createServer: (input: McpServerCreate) => Promise<McpServer>;
  updateServer: (id: string, input: McpServerUpdate) => Promise<McpServer>;
  deleteServer: (id: string) => Promise<void>;
  probeServer: (id: string) => Promise<McpProbeResult>;
  setToolApproval: (toolKey: string, decision: ToolApprovalDecision) => void;
}

export const useMcpStore = create<McpState>((set, get) => ({
  servers: [],
  probeResults: {},
  approvals: {},
  loading: false,
  error: null,

  loadServers: async () => {
    set({ loading: true, error: null });
    try {
      const list = await mcpApi.list();
      set({ servers: list, loading: false });
      return list;
    } catch (error) {
      set({
        loading: false,
        error: error instanceof Error ? error.message : '加载 MCP 配置失败',
      });
      return [];
    }
  },

  createServer: async (input) => {
    const created = await mcpApi.create(input);
    set({ servers: [created, ...get().servers], error: null });
    return created;
  },

  updateServer: async (id, input) => {
    const updated = await mcpApi.update(id, input);
    set({
      servers: get().servers.map((item) => (item.id === id ? updated : item)),
      error: null,
    });
    return updated;
  },

  deleteServer: async (id) => {
    await mcpApi.remove(id);
    set({
      servers: get().servers.filter((item) => item.id !== id),
      error: null,
    });
  },

  probeServer: async (id) => {
    const result = await mcpApi.probe(id);
    set({ probeResults: { ...get().probeResults, [id]: result } });
    return result;
  },

  setToolApproval: (toolKey, decision) =>
    set({ approvals: { ...get().approvals, [toolKey]: decision } }),
}));
