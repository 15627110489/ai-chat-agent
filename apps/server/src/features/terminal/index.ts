import type { FastifyInstance } from 'fastify';
import { registerTerminalRoutes } from './routes.js';

export function registerTerminalFeature(
  app: FastifyInstance,
  resolveWorkspacePath: (projectId: string) => string,
): void {
  registerTerminalRoutes(app, resolveWorkspacePath);
}
