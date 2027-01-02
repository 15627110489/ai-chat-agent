import { McpServerCreateSchema, McpServerUpdateSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import { MCP_CATALOG_TEMPLATES } from './catalog.js';
import type { McpService } from './service.js';

export function registerMcpRoutes(app: FastifyInstance, service: McpService): void {
  app.get('/api/mcp/catalog', async (_request, reply) => {
    return reply.send(MCP_CATALOG_TEMPLATES);
  });

  app.get('/api/mcp/servers', async (_request, reply) => {
    return reply.send(service.list());
  });

  app.post('/api/mcp/servers', async (request, reply) => {
    const body = McpServerCreateSchema.parse(request.body ?? {});
    return reply.status(201).send(service.create(body));
  });

  app.put<{ Params: { id: string } }>('/api/mcp/servers/:id', async (request, reply) => {
    const body = McpServerUpdateSchema.parse(request.body ?? {});
    return reply.send(service.update(request.params.id, body));
  });

  app.delete<{ Params: { id: string } }>('/api/mcp/servers/:id', async (request, reply) => {
    service.delete(request.params.id);
    return reply.send({ ok: true });
  });

  app.post<{ Params: { id: string } }>('/api/mcp/servers/:id/probe', async (request, reply) => {
    return reply.send(await service.probe(request.params.id));
  });
}
