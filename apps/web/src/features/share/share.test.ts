import { describe, expect, it } from 'vitest';
import { extractSharePreview } from './api';

describe('share feature helpers', () => {
  it('extracts first user and assistant text previews cleanly', () => {
    const preview = extractSharePreview([
      { role: 'user', parts: [{ type: 'text', text: 'Explain microkernels' }] },
      {
        role: 'assistant',
        parts: [
          { type: 'reasoning', text: 'hidden thinking' },
          { type: 'text', text: 'A microkernel keeps core minimal.' },
        ],
      },
    ]);
    expect(preview.firstUserText).toBe('Explain microkernels');
    expect(preview.firstAssistantText).toBe('A microkernel keeps core minimal.');
  });
});
