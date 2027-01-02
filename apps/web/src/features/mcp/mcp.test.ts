import { describe, expect, it } from 'vitest';
import { filterCatalogTemplates } from './components/PluginsHubView';
import { classifyToolRisk, parseKeyValueLines } from './logic';
import { useMcpStore } from './store';

describe('mcp feature helpers and approval store', () => {
  it('classifies tool risk levels deterministically', () => {
    expect(classifyToolRisk('workspace.list_files')).toBe('low');
    expect(classifyToolRisk('config.update_entry')).toBe('medium');
    expect(classifyToolRisk('shell.exec_delete')).toBe('high');
  });

  it('parses KEY=VALUE lines cleanly', () => {
    expect(parseKeyValueLines('TOKEN=abc=123\n\ninvalid\nMODE=prod')).toEqual({
      TOKEN: 'abc=123',
      MODE: 'prod',
    });
  });

  it('tracks tool approval decisions in store', () => {
    useMcpStore.getState().setToolApproval('call_1', 'approved');
    useMcpStore.getState().setToolApproval('call_2', 'rejected');
    expect(useMcpStore.getState().approvals.call_1).toBe('approved');
    expect(useMcpStore.getState().approvals.call_2).toBe('rejected');
  });

  it('filters MCP catalog templates by category, installed state, and query', () => {
    const templates = [
      { id: 'git', name: 'Git', category: 'dev' as const, description: 'Git diffs', transport: 'stdio' as const, command: 'uvx', args: [], envKeys: [] },
      { id: 'sqlite', name: 'SQLite', category: 'data' as const, description: 'SQL DB', transport: 'stdio' as const, command: 'uvx', args: [], envKeys: [] },
    ];
    expect(filterCatalogTemplates(templates, new Set(['git']), 'installed', '').map((t) => t.id)).toEqual(['git']);
    expect(filterCatalogTemplates(templates, new Set(), 'data', '').map((t) => t.id)).toEqual(['sqlite']);
    expect(filterCatalogTemplates(templates, new Set(), 'all', 'diff').map((t) => t.id)).toEqual(['git']);
  });
});
