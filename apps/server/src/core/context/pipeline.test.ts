import { describe, expect, it } from 'vitest';
import { ContextPipeline } from './pipeline.js';

describe('ContextPipeline', () => {
  it('orders contributors strictly ascending by priority (static before dynamic)', async () => {
    const pipeline = new ContextPipeline();
    pipeline.register({
      id: 'dynamic-mode',
      priority: 85,
      contribute: (input) => (input.studyMode ? 'DYNAMIC_STUDY' : null),
    });
    pipeline.register({
      id: 'global-static',
      priority: 10,
      contribute: () => 'GLOBAL_STATIC',
    });
    pipeline.register({
      id: 'user-static',
      priority: 20,
      contribute: () => 'USER_STATIC',
    });

    const result = await pipeline.build({
      sessionId: 'sess_1',
      systemPrompt: '',
      studyMode: true,
      canvasMode: false,
      thinkLonger: false,
      activeSkills: [],
    });

    expect(result).toBe('GLOBAL_STATIC\n\nUSER_STATIC\n\nDYNAMIC_STUDY');
  });
});
