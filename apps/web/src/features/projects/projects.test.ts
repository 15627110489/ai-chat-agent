import { describe, expect, it } from 'vitest';
import { formatFileSize, getParentSubPath, useProjectsStore } from './store';

describe('projects feature helpers and store', () => {
  it('computes parent sub-paths safely', () => {
    expect(getParentSubPath('')).toBe('');
    expect(getParentSubPath('src')).toBe('');
    expect(getParentSubPath('src/core/http')).toBe('src/core');
    expect(getParentSubPath('src/core/')).toBe('src');
  });

  it('formats file sizes cleanly', () => {
    expect(formatFileSize(512)).toBe('512 B');
    expect(formatFileSize(2048)).toBe('2.0 KB');
    expect(formatFileSize(2 * 1024 * 1024)).toBe('2.0 MB');
  });

  it('toggles modal state and resets file state on active project change', () => {
    useProjectsStore.getState().setModalOpen(true);
    expect(useProjectsStore.getState().modalOpen).toBe(true);
    useProjectsStore.getState().setActiveProjectId('proj_1');
    expect(useProjectsStore.getState().activeProjectId).toBe('proj_1');
    expect(useProjectsStore.getState().filesPath).toBe('');
    expect(useProjectsStore.getState().files).toEqual([]);
  });
});
