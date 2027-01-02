import { describe, expect, it } from 'vitest';
import { ContextPipeline } from '../../core/context/pipeline.js';
import { createDb } from '../../core/db/client.js';
import { MemoryService } from './service.js';

describe('MemoryService', () => {
  it('supports CRUD, caps pinned memories at 15, and isolates by project', () => {
    const ctx = createDb(':memory:');
    try {
      const service = new MemoryService(ctx.db);
      for (let i = 1; i <= 18; i += 1) {
        service.create({
          content: `Global rule ${i}`,
          category: 'preference',
          project_id: null,
          is_pinned: true,
        });
      }
      service.create({
        content: 'Unpinned note',
        category: 'fact',
        project_id: null,
        is_pinned: false,
      });
      service.create({
        content: 'Project A only',
        category: 'constraint',
        project_id: 'proj_a',
        is_pinned: true,
      });
      service.create({
        content: 'Project B only',
        category: 'constraint',
        project_id: 'proj_b',
        is_pinned: true,
      });

      const globalPinned = service.getPinnedForContext(null);
      expect(globalPinned).toHaveLength(15);
      expect(globalPinned.some((m) => m.content === 'Unpinned note')).toBe(false);
      expect(globalPinned.some((m) => m.content === 'Project A only')).toBe(false);

      const projAPinned = service.getPinnedForContext('proj_a');
      expect(projAPinned).toHaveLength(15);
      expect(projAPinned.some((m) => m.content === 'Project A only')).toBe(true);
      expect(projAPinned.some((m) => m.content === 'Project B only')).toBe(false);

      const first = service.list()[0];
      expect(first).toBeDefined();
      const updated = service.update(first!.id, { content: 'Updated memory' });
      expect(updated.content).toBe('Updated memory');
      service.delete(first!.id);
      expect(service.list().some((m) => m.id === first!.id)).toBe(false);
    } finally {
      ctx.close();
    }
  });

  it('skips memory injection when temporaryChat is true', async () => {
    const ctx = createDb(':memory:');
    try {
      const service = new MemoryService(ctx.db);
      service.create({
        content: 'SECRET_USER_PREFERENCE',
        category: 'preference',
        project_id: null,
        is_pinned: true,
      });
      const pipeline = new ContextPipeline();
      pipeline.register({
        id: 'feature.memory',
        priority: 20,
        contribute: (input) =>
          service.buildMemoryContext({
            projectId: input.projectId,
            temporaryChat: input.temporaryChat,
          }),
      });

      const normalCtx = await pipeline.build({
        sessionId: 's1',
        temporaryChat: false,
        systemPrompt: '',
        studyMode: false,
        canvasMode: false,
        thinkLonger: false,
        activeSkills: [],
      });
      const tempCtx = await pipeline.build({
        sessionId: 's2',
        temporaryChat: true,
        systemPrompt: '',
        studyMode: false,
        canvasMode: false,
        thinkLonger: false,
        activeSkills: [],
      });

      expect(normalCtx).toContain('SECRET_USER_PREFERENCE');
      expect(tempCtx).toBe('');
    } finally {
      ctx.close();
    }
  });
});
