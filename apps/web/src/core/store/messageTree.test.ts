import type { Message } from '@app/contracts';
import { describe, expect, it } from 'vitest';
import { findLatestDescendant, getActiveBranchPath, getSiblingInfo } from './messageTree';

function makeMsg(id: string, parentId: string | null, role: 'user' | 'assistant'): Message {
  return {
    id,
    session_id: 's1',
    parent_id: parentId,
    role,
    parts: [{ type: 'text', text: id }],
    created_at: '2027-01-01T00:00:00.000Z',
  };
}

describe('frontend messageTree helpers', () => {
  it('resolves active branch path, latest descendant, and sibling navigation', () => {
    const u1 = makeMsg('u1', null, 'user');
    const a1 = makeMsg('a1', 'u1', 'assistant');
    const u2 = makeMsg('u2', null, 'user');
    const a2 = makeMsg('a2', 'u2', 'assistant');
    const all = [u1, a1, u2, a2];

    expect(getActiveBranchPath(all, 'a1').map((m) => m.id)).toEqual(['u1', 'a1']);
    expect(getActiveBranchPath(all, 'a2').map((m) => m.id)).toEqual(['u2', 'a2']);
    expect(findLatestDescendant(all, 'u1')).toBe('a1');

    const info1 = getSiblingInfo(all, u1);
    expect(info1).toEqual({ index: 0, total: 2, prevId: null, nextId: 'u2' });

    const info2 = getSiblingInfo(all, u2);
    expect(info2).toEqual({ index: 1, total: 2, prevId: 'u1', nextId: null });
  });
});
