import fs from 'node:fs';
import path from 'node:path';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';

export interface DevLogEntry {
  ts: string;
  source: 'server' | 'client';
  level: 'info' | 'warn' | 'error';
  turnId?: string;
  sessionId?: string;
  module: string;
  code?: string;
  message: string;
  durationMs?: number;
  stack?: string;
}

const ClientLogSchema = z.object({
  level: z.enum(['info', 'warn', 'error']).default('error'),
  message: z.string().min(1).max(2000),
  code: z.string().max(120).optional(),
  module: z.string().max(120).default('web.runtime'),
  turnId: z.string().max(120).optional(),
  sessionId: z.string().max(120).optional(),
  stack: z.string().max(4000).optional(),
});

export class DevLogger {
  private readonly filePath: string | null;

  constructor(filePath: string | null) {
    this.filePath = filePath;
    if (filePath) {
      fs.mkdirSync(path.dirname(path.resolve(filePath)), { recursive: true });
    }
  }

  log(entry: Omit<DevLogEntry, 'ts'>): void {
    if (!this.filePath) {
      return;
    }
    const line = JSON.stringify({
      ts: new Date().toISOString(),
      ...entry,
    });
    try {
      fs.appendFileSync(this.filePath, `${line}\n`, 'utf8');
    } catch {
      // Logging failure must never break the main request path.
    }
  }
}

export function registerDevLogRoute(app: FastifyInstance, logger: DevLogger): void {
  app.post('/api/dev/client-log', async (request, reply) => {
    const parsed = ClientLogSchema.parse(request.body);
    logger.log({
      source: 'client',
      level: parsed.level,
      module: parsed.module,
      code: parsed.code,
      message: parsed.message,
      turnId: parsed.turnId,
      sessionId: parsed.sessionId,
      stack: parsed.stack,
    });
    return reply.send({ ok: true });
  });
}
