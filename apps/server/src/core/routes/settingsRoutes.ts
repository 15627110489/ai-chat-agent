import type { FastifyInstance } from 'fastify';
import {
  PersonalizationUpdateSchema,
  type SettingsService,
} from '../services/settingsService.js';

export function registerSettingsRoutes(app: FastifyInstance, service: SettingsService): void {
  app.get('/api/settings', async (_request, reply) => {
    return reply.send(service.getPersonalization());
  });

  app.put('/api/settings', async (request, reply) => {
    const patch = PersonalizationUpdateSchema.parse(request.body);
    const updated = service.updatePersonalization(patch);
    return reply.send(updated);
  });
}
