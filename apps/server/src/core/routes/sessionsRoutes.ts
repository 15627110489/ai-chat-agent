import { SessionCreateSchema, SessionUpdateSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import type { SessionsService } from '../services/sessionsService.js';
import type { SettingsService } from '../services/settingsService.js';

export function registerSessionsRoutes(
  app: FastifyInstance,
  sessions: SessionsService,
  settings: SettingsService,
): void {
  app.get('/api/sessions', async (_request, reply) => {
    return reply.send(sessions.list());
  });

  app.post('/api/sessions', async (request, reply) => {
    const rawBody = (request.body ?? {}) as Record<string, unknown>;
    const prefs = settings.getPersonalization();
    const parsed = SessionCreateSchema.parse({
      sandbox_mode: prefs.default_sandbox_mode,
      reasoning_effort: prefs.default_reasoning_effort,
      ...rawBody,
    });
    const created = sessions.create(parsed);
    return reply.status(201).send(created);
  });

  app.get<{ Params: { id: string } }>('/api/sessions/:id', async (request, reply) => {
    return reply.send(sessions.getDetail(request.params.id));
  });

  app.patch<{ Params: { id: string } }>('/api/sessions/:id', async (request, reply) => {
    const body = SessionUpdateSchema.parse(request.body);
    return reply.send(sessions.update(request.params.id, body));
  });

  app.delete<{ Params: { id: string } }>('/api/sessions/:id', async (request, reply) => {
    sessions.delete(request.params.id);
    return reply.send({ ok: true });
  });
}
