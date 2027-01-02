import { beforeEach, describe, expect, it } from 'vitest';
import { isAllowedBrowserPreviewUrl, useWorkbenchStore } from './store';

describe('workbench multi-tab split store & URL guard', () => {
  beforeEach(() => {
    useWorkbenchStore.getState().reset();
  });

  it('opens, splits horizontally/vertically, and closes tabs cleanly', () => {
    const store = useWorkbenchStore.getState();
    const editorId = store.openTab('editor');
    const termId = store.openTab('terminal');
    expect(useWorkbenchStore.getState().tabs).toHaveLength(2);
    expect(useWorkbenchStore.getState().activeTabId).toBe(termId);

    store.setSplitMode('horizontal');
    expect(useWorkbenchStore.getState().splitMode).toBe('horizontal');
    expect(useWorkbenchStore.getState().secondaryTabId).toBe(editorId);

    store.closeTab(termId);
    expect(useWorkbenchStore.getState().tabs).toHaveLength(1);
    expect(useWorkbenchStore.getState().activeTabId).toBe(editorId);
  });

  it('blocks insecure or dangerous embedded browser URLs', () => {
    expect(isAllowedBrowserPreviewUrl('https://openai.com')).toBe(true);
    expect(isAllowedBrowserPreviewUrl('http://127.0.0.1:5173')).toBe(true);
    expect(isAllowedBrowserPreviewUrl('http://localhost:8000')).toBe(true);
    expect(isAllowedBrowserPreviewUrl('http://evil.example.com')).toBe(false);
    expect(isAllowedBrowserPreviewUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedBrowserPreviewUrl('javascript:alert(1)')).toBe(false);
  });
});
