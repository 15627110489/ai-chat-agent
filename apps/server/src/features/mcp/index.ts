import type { FastifyInstance } from 'fastify';
import type { AppDb } from '../../core/db/client.js';
import { registerMcpRoutes } from './routes.js';
import { McpService } from './service.js';

export function registerMcpFeature(app: FastifyInstance, db: AppDb): McpService {
  const service = new McpService(db);
  registerMcpRoutes(app, service);
  return service;
}
