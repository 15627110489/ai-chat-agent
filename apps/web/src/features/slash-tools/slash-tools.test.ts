import { beforeEach, describe, expect, it } from 'vitest';
import {
  computeDistanceFromBottom,
  cycleSlashIndex,
  DEFAULT_SLASH_TOOLS,
  extractSlashQuery,
  filterSlashActions,
  filterSlashTools,
  isNearBottom,
  nextAutoScrollState,
} from './logic';
import { useSlashToolsStore } from './store';

describe('slash tools & scroll lock-break', () => {
  beforeEach(() => {
    useSlashToolsStore.getState().reset();
  });

  it('extracts slash queries and filters tools without hijacking mock commands', () => {
    expect(extractSlashQuery('/')).toBe('');
    expect(extractSlashQuery('/deep')).toBe('deep');
    expect(extractSlashQuery('hello')).toBeNull();
    expect(extractSlashQuery('/search query')).toBeNull();

    expect(filterSlashTools(DEFAULT_SLASH_TOOLS, '')).toHaveLength(4);
    expect(filterSlashTools(DEFAULT_SLASH_TOOLS, 'deep').map((t) => t.id)).toEqual([
      'deep_research',
    ]);
    expect(filterSlashTools(DEFAULT_SLASH_TOOLS, 'mock-reasoning')).toEqual([]);
  });

  it('cycles slash menu index with wrap-around', () => {
    expect(cycleSlashIndex(0, 4, -1)).toBe(3);
    expect(cycleSlashIndex(3, 4, 1)).toBe(0);
    expect(cycleSlashIndex(1, 4, 1)).toBe(2);
    expect(cycleSlashIndex(0, 0, 1)).toBe(0);
  });

  it('locks and unlocks auto-scroll at the 48px threshold', () => {
    expect(computeDistanceFromBottom({ scrollHeight: 1000, scrollTop: 500, clientHeight: 500 })).toBe(0);
    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 452, clientHeight: 500 })).toBe(true);
    expect(nextAutoScrollState({ scrollHeight: 1000, scrollTop: 452, clientHeight: 500 })).toBe(true);

    expect(isNearBottom({ scrollHeight: 1000, scrollTop: 451, clientHeight: 500 })).toBe(false);
    expect(nextAutoScrollState({ scrollHeight: 1000, scrollTop: 300, clientHeight: 500 })).toBe(false);
  });

  it('manages selected tools with deduplication in store', () => {
    const store = useSlashToolsStore.getState();
    store.addTool('search');
    store.addTool('search');
    store.addTool('plan');
    expect(useSlashToolsStore.getState().selectedTools).toEqual(['search', 'plan']);

    useSlashToolsStore.getState().removeTool('search');
    expect(useSlashToolsStore.getState().selectedTools).toEqual(['plan']);

    useSlashToolsStore.getState().clearTools();
    expect(useSlashToolsStore.getState().selectedTools).toEqual([]);
  });

  it('filters extended slash actions cleanly', () => {
    expect(filterSlashActions('')).toHaveLength(6);
    expect(filterSlashActions('mcp').map((a) => a.id)).toEqual(['mcp']);
    expect(filterSlashActions('分支').map((a) => a.id)).toEqual(['branch']);
  });
});
