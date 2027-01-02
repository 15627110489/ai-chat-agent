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

  app.get<{ Params: { id: string }; Querystring: { path?: string } }>(
    '/api/projects/:id/files',
    async (request, reply) => {
      const subPath = typeof request.query.path === 'string' ? request.query.path : '';
      return reply.send(service.listWorkspaceFiles(request.params.id, subPath));
    },
  );
}
