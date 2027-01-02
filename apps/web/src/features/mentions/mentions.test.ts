import { beforeEach, describe, expect, it } from 'vitest';
import { extractMentionQuery, stripTrailingMention } from './logic';
import { useMentionsStore } from './store';

describe('mentions helpers and store', () => {
  beforeEach(() => {
    useMentionsStore.getState().clearMentions();
  });

  it('extracts and strips trailing @ queries accurately', () => {
    expect(extractMentionQuery('@App')).toBe('App');
    expect(extractMentionQuery('check @src/index.ts')).toBe('src/index.ts');
    expect(extractMentionQuery('hello world')).toBeNull();
    expect(extractMentionQuery('email@domain.com')).toBeNull();
    expect(stripTrailingMention('check @App.tsx')).toBe('check ');
    expect(stripTrailingMention('@App.tsx')).toBe('');
  });

  it('deduplicates, removes, and clears mention chips', () => {
    const store = useMentionsStore.getState();
    store.addMention({ id: 'file:a.ts', kind: 'file', label: 'a.ts', refPath: 'a.ts' });
    store.addMention({ id: 'file:a.ts', kind: 'file', label: 'a.ts', refPath: 'a.ts' });
    store.addMention({ id: 'sess:1', kind: 'session', label: 'Prev chat', sessionId: '1' });
    expect(useMentionsStore.getState().mentions).toHaveLength(2);
    useMentionsStore.getState().removeMention('file:a.ts');
    expect(useMentionsStore.getState().mentions).toHaveLength(1);
    useMentionsStore.getState().clearMentions();
    expect(useMentionsStore.getState().mentions).toHaveLength(0);
  });
});
