import { MemoryCreateSchema, MemoryUpdateSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import type { MemoryService } from './service.js';

export function registerMemoryRoutes(app: FastifyInstance, service: MemoryService): void {
  app.get<{ Querystring: { project_id?: string } }>('/api/memories', async (request, reply) => {
    const projectId = request.query.project_id;
    return reply.send(service.list(projectId));
  });

  app.post('/api/memories', async (request, reply) => {
    const body = MemoryCreateSchema.parse(request.body ?? {});
    return reply.status(201).send(service.create(body));
  });

  app.put<{ Params: { id: string } }>('/api/memories/:id', async (request, reply) => {
    const body = MemoryUpdateSchema.parse(request.body ?? {});
    return reply.send(service.update(request.params.id, body));
  });

  app.delete<{ Params: { id: string } }>('/api/memories/:id', async (request, reply) => {
    service.delete(request.params.id);
    return reply.send({ ok: true });
  });
}
