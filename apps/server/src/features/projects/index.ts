import type { FastifyInstance } from 'fastify';
import type { ContextPipeline } from '../../core/context/pipeline.js';
import type { AppDb } from '../../core/db/client.js';
import { registerProjectsRoutes } from './routes.js';
import { ProjectsService } from './service.js';

export function registerProjectsFeature(
  app: FastifyInstance,
  db: AppDb,
  contextPipeline: ContextPipeline,
): ProjectsService {
  const service = new ProjectsService(db);

  // Priority 30: project-scoped instructions (strictly isolated by projectId)
  contextPipeline.register({
    id: 'feature.projects',
    priority: 30,
    contribute: (input) => service.buildProjectContext(input.projectId),
  });

  registerProjectsRoutes(app, service);
  return service;
}
