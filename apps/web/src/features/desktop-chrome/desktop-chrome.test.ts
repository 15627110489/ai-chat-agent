import { beforeEach, describe, expect, it } from 'vitest';
import { canGoBack, canGoForward, useNavHistoryStore } from './historyStore';

describe('desktop-chrome session navigation history', () => {
  beforeEach(() => {
    useNavHistoryStore.getState().reset();
  });

  it('pushes sessions, navigates back/forward, and truncates forward branch on new push', () => {
    const store = useNavHistoryStore.getState();
    store.push('s1');
    store.push('s2');
    store.push('s2'); // dedupe consecutive
    store.push('s3');

    let state = useNavHistoryStore.getState();
    expect(state.stack).toEqual(['s1', 's2', 's3']);
    expect(canGoBack(state.stack, state.index)).toBe(true);
    expect(canGoForward(state.stack, state.index)).toBe(false);

    expect(state.back()).toBe('s2');
    expect(useNavHistoryStore.getState().back()).toBe('s1');
    expect(useNavHistoryStore.getState().back()).toBeNull();
    expect(useNavHistoryStore.getState().forward()).toBe('s2');

    useNavHistoryStore.getState().push('s4');
    state = useNavHistoryStore.getState();
    expect(state.stack).toEqual(['s1', 's2', 's4']);
    expect(canGoForward(state.stack, state.index)).toBe(false);
  });
});
