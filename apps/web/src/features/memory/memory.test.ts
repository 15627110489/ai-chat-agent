import { describe, expect, it } from 'vitest';
import { countPinnedMemories, MEMORY_CATEGORY_LABELS } from './store';

describe('memory feature helpers', () => {
  it('counts pinned memories accurately', () => {
    const now = new Date().toISOString();
    expect(
      countPinnedMemories([
        { id: '1', content: 'A', category: 'preference', project_id: null, is_pinned: true, created_at: now, updated_at: now },
        { id: '2', content: 'B', category: 'fact', project_id: null, is_pinned: false, created_at: now, updated_at: now },
        { id: '3', content: 'C', category: 'constraint', project_id: null, is_pinned: true, created_at: now, updated_at: now },
      ]),
    ).toBe(2);
  });

  it('defines labels for all memory categories', () => {
    expect(Object.keys(MEMORY_CATEGORY_LABELS)).toEqual(['preference', 'fact', 'constraint', 'workflow']);
  });
});
