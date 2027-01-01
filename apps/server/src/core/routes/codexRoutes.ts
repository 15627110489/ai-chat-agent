import { CodexStatusSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import type { AgentEngine } from '../engine/types.js';

export function registerCodexRoutes(app: FastifyInstance, engine: AgentEngine): void {
  app.get('/api/codex/status', async (_request, reply) => {
    const status = await engine.checkStatus();
    const safe = CodexStatusSchema.parse({
      available: status.available,
      version: status.version,
      authenticated: status.authenticated,
      account_type: status.account_type,
      plan_type: status.plan_type,
      models: status.models,
      error: status.error,
    });
    return reply.send(safe);
  });
}
