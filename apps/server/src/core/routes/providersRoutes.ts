import { ProviderCreateSchema, ProviderUpdateSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import type { ProvidersService } from '../services/providersService.js';

export function registerProvidersRoutes(
  app: FastifyInstance,
  service: ProvidersService,
  mode: 'codex' | 'mock' = 'codex',
): void {
  app.get('/api/providers', async (_request, reply) => {
    return reply.send(service.list());
  });

  app.get('/api/providers/models', async (_request, reply) => {
    return reply.send(service.listModels(mode));
  });

  app.post('/api/providers', async (request, reply) => {
    const body = ProviderCreateSchema.parse(request.body);
    const created = service.create(body);
    return reply.status(201).send(created);
  });

  app.put<{ Params: { id: string } }>('/api/providers/:id', async (request, reply) => {
    const body = ProviderUpdateSchema.parse(request.body);
    const updated = service.update(request.params.id, body);
    return reply.send(updated);
  });

  app.delete<{ Params: { id: string } }>('/api/providers/:id', async (request, reply) => {
    service.delete(request.params.id);
    return reply.send({ ok: true });
  });
}
