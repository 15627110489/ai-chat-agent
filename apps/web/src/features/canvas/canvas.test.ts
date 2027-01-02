import { beforeEach, describe, expect, it } from 'vitest';
import { clampRailWidth, computeSplitDiff, summarizeDiff } from './diff';
import { useCanvasStore } from './store';

describe('canvas rail width, split diff & store', () => {
  beforeEach(() => {
    useCanvasStore.getState().reset();
  });

  it('clamps rail width to min 360px and responsive viewport cap', () => {
    expect(clampRailWidth(200, 1280)).toBe(360);
    expect(clampRailWidth(900, 1280)).toBe(704);
    expect(clampRailWidth(480, 1280)).toBe(480);
    expect(clampRailWidth(600, 960)).toBe(441);
  });

  it('computes paired split diff rows and counts for equal, insert, delete, and replace', () => {
    const equalRows = computeSplitDiff('a\nb', 'a\nb');
    expect(summarizeDiff(equalRows)).toEqual({ added: 0, removed: 0 });
    expect(equalRows).toHaveLength(2);

    const replaceRows = computeSplitDiff('const x = 1;\nconst y = 2;', 'const x = 10;\nconst y = 2;\nconst z = 3;');
    expect(summarizeDiff(replaceRows)).toEqual({ added: 2, removed: 1 });
    expect(replaceRows[0]?.leftKind).toBe('del');
    expect(replaceRows[0]?.rightKind).toBe('add');
    expect(replaceRows[1]?.leftKind).toBe('equal');
    expect(replaceRows[2]?.leftKind).toBe('empty');
    expect(replaceRows[2]?.rightKind).toBe('add');
  });

  it('tracks create/update diff baselines and draft edits in useCanvasStore', () => {
    const store = useCanvasStore.getState();
    store.openArtifact({
      artifactId: 'art_1',
      title: 'Demo',
      language: 'ts',
      operation: 'create',
      content: 'line 1',
    });
    expect(useCanvasStore.getState().documents['art_1']?.originalContent).toBe('');

    useCanvasStore.getState().openArtifact({
      artifactId: 'art_1',
      title: 'Demo',
      language: 'ts',
      operation: 'replace',
      content: 'line 1\nline 2',
    });
    expect(useCanvasStore.getState().documents['art_1']?.originalContent).toBe('line 1');

    useCanvasStore.getState().updateDraftContent('art_1', 'line 1\nline 2 edited');
    useCanvasStore.getState().setViewMode('diff');
    expect(useCanvasStore.getState().documents['art_1']?.content).toBe('line 1\nline 2 edited');
    expect(useCanvasStore.getState().viewMode).toBe('diff');
  });
});
