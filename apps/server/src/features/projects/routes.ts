import { ProjectCreateSchema, ProjectUpdateSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import type { ProjectsService } from './service.js';

export function registerProjectsRoutes(app: FastifyInstance, service: ProjectsService): void {
  app.get('/api/projects', async (_request, reply) => {
    return reply.send(service.list());
  });

  app.post('/api/projects', async (request, reply) => {
    const body = ProjectCreateSchema.parse(request.body ?? {});
    return reply.status(201).send(service.create(body));
  });

  app.put<{ Params: { id: string } }>('/api/projects/:id', async (request, reply) => {
    const body = ProjectUpdateSchema.parse(request.body ?? {});
    return reply.send(service.update(request.params.id, body));
  });

  app.delete<{ Params: { id: string } }>('/api/projects/:id', async (request, reply) => {
    service.delete(request.params.id);
    return reply.send({ ok: true });
  });

  app.get<{ Params: { id: string }; Querystring: { path?: string; query?: string; limit?: string } }>(
    '/api/projects/:id/files',
    async (request, reply) => {
      if (typeof request.query.query === 'string') {
        const limit = request.query.limit ? Number(request.query.limit) : 30;
        return reply.send(
          service.searchWorkspaceFiles(
            request.params.id,
            request.query.query,
            Number.isFinite(limit) ? limit : 30,
          ),
        );
      }
      const subPath = typeof request.query.path === 'string' ? request.query.path : '';
      return reply.send(service.listWorkspaceFiles(request.params.id, subPath));
    },
  );

  app.get<{ Params: { id: string }; Querystring: { relPath?: string } }>(
    '/api/projects/:id/file-content',
    async (request, reply) => {
      const relPath = typeof request.query.relPath === 'string' ? request.query.relPath : '';
      return reply.send(service.readWorkspaceFileSnippet(request.params.id, relPath));
    },
  );
}
