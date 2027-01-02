import type { FastifyInstance } from 'fastify';
import type { ContextPipeline } from '../../core/context/pipeline.js';
import type { AppDb } from '../../core/db/client.js';
import { registerMemoryRoutes } from './routes.js';
import { MemoryService } from './service.js';

export function registerMemoryFeature(
  app: FastifyInstance,
  db: AppDb,
  contextPipeline: ContextPipeline,
): MemoryService {
  const service = new MemoryService(db);

  // Priority 20: pinned long-term memories (skipped during Temporary Chat)
  contextPipeline.register({
    id: 'feature.memory',
    priority: 20,
    contribute: (input) =>
      service.buildMemoryContext({
        projectId: input.projectId,
        temporaryChat: input.temporaryChat,
      }),
  });

  registerMemoryRoutes(app, service);
  return service;
}
