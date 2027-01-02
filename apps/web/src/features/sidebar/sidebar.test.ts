import type { SessionSummary } from '@app/contracts';
import { beforeEach, describe, expect, it } from 'vitest';
import { groupCodexSessions, groupSessionsForSidebar } from './grouping';
import { useSidebarStore } from './store';

function makeSession(overrides: Partial<SessionSummary> & { id: string; title: string; updated_at: string }): SessionSummary {
  return {
    project_id: null,
    provider_id: null,
    model: null,
    system_prompt: '',
    sandbox_mode: 'read_only',
    reasoning_effort: 'low',
    active_leaf_id: null,
    codex_thread_id: null,
    compacted_summary: '',
    is_pinned: false,
    is_archived: false,
    created_at: overrides.updated_at,
    ...overrides,
  };
}

describe('sidebar grouping & store', () => {
  beforeEach(() => {
    useSidebarStore.getState().reset();
  });

  it('groups pinned, projects, and all 5 recent time buckets while skipping archived', () => {
    const now = new Date('2027-01-15T12:00:00.000Z');
    const items: SessionSummary[] = [
      makeSession({ id: 'pin-old', title: 'Pinned Old', updated_at: '2026-11-01T10:00:00.000Z', is_pinned: true }),
      makeSession({ id: 'pin-new', title: 'Pinned New', updated_at: '2027-01-15T10:00:00.000Z', is_pinned: true }),
      makeSession({ id: 'proj-1', title: 'Project Task', updated_at: '2027-01-15T09:00:00.000Z', project_id: 'repo-alpha' }),
      makeSession({ id: 'arch-1', title: 'Archived', updated_at: '2027-01-15T11:00:00.000Z', is_archived: true }),
      makeSession({ id: 't-today', title: 'Today Chat', updated_at: '2027-01-15T08:00:00.000Z' }),
      makeSession({ id: 't-yest', title: 'Yesterday Chat', updated_at: '2027-01-14T08:00:00.000Z' }),
      makeSession({ id: 't-7d', title: 'Week Chat', updated_at: '2027-01-10T08:00:00.000Z' }),
      makeSession({ id: 't-30d', title: 'Month Chat', updated_at: '2026-12-25T08:00:00.000Z' }),
      makeSession({ id: 't-old', title: 'Older Chat', updated_at: '2026-10-01T08:00:00.000Z' }),
    ];

    const grouped = groupSessionsForSidebar(items, { now });
    expect(grouped.pinned.map((s) => s.id)).toEqual(['pin-new', 'pin-old']);
    expect(grouped.projects).toHaveLength(1);
    expect(grouped.projects[0]?.projectId).toBe('repo-alpha');
    expect(grouped.recent.map((b) => b.key)).toEqual([
      'today',
      'yesterday',
      'previous_7_days',
      'previous_30_days',
      'older',
    ]);
    expect(grouped.recent.flatMap((b) => b.sessions.map((s) => s.id))).not.toContain('arch-1');
  });

  it('filters by query and splits Codex active tasks when streaming', () => {
    const items: SessionSummary[] = [
      makeSession({ id: 's1', title: 'Fix Auth Bug', updated_at: '2027-01-15T10:00:00.000Z' }),
      makeSession({ id: 's2', title: 'Write Docs', updated_at: '2027-01-15T09:00:00.000Z' }),
    ];

    const filtered = groupSessionsForSidebar(items, { query: 'auth' });
    expect(filtered.recent.flatMap((b) => b.sessions.map((s) => s.id))).toEqual(['s1']);

    const codex = groupCodexSessions(items, '', 's1', true);
    expect(codex.activeTasks.map((s) => s.id)).toEqual(['s1']);
    expect(codex.worktreeSessions.map((s) => s.id)).toEqual(['s2']);
  });

  it('manages mode, collapse, and search transitions in useSidebarStore', () => {
    const store = useSidebarStore.getState();
    expect(store.mode).toBe('codex');
    expect(store.collapsed).toBe(false);

    store.setMode('chatgpt');
    store.toggleCollapsed();
    store.toggleSearch();
    store.setSearchQuery('test');

    let next = useSidebarStore.getState();
    expect(next.mode).toBe('chatgpt');
    expect(next.collapsed).toBe(true);
    expect(next.searchOpen).toBe(true);
    expect(next.searchQuery).toBe('test');

    next.toggleSearch();
    next = useSidebarStore.getState();
    expect(next.searchOpen).toBe(false);
    expect(next.searchQuery).toBe('');
  });
});
