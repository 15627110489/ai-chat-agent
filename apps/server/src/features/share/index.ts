import type { FastifyInstance } from 'fastify';
import type { AppDb } from '../../core/db/client.js';
import type { SessionsService } from '../../core/services/sessionsService.js';
import { registerShareRoutes } from './routes.js';
import { ShareService } from './service.js';

export function registerShareFeature(
  app: FastifyInstance,
  db: AppDb,
  sessions: SessionsService,
): ShareService {
  const service = new ShareService(db, sessions);
  registerShareRoutes(app, service);
  return service;
}
