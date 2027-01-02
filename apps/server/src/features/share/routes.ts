import type { FastifyInstance } from 'fastify';
import type { ShareService } from './service.js';

export function registerShareRoutes(app: FastifyInstance, service: ShareService): void {
  app.post<{ Params: { id: string } }>('/api/sessions/:id/share-snapshot', async (request, reply) => {
    return reply.status(201).send(service.createSnapshot(request.params.id));
  });

  app.get<{ Params: { shareId: string } }>('/api/shares/:shareId', async (request, reply) => {
    const html = service.getSnapshotHtml(request.params.shareId);
    return reply.type('text/html; charset=utf-8').send(html);
  });
}
