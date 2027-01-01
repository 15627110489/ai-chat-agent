import { describe, expect, it } from 'vitest';
import { createDb } from '../db/client.js';
import { MockAgentEngine } from '../engine/mockEngine.js';
import { buildServer } from './server.js';

describe('health endpoint', () => {
  it('returns ok: true and active engine mode', async () => {
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(),
      mode: 'mock',
      uploadsDir: ':memory:',
      logFilePath: null,
      isDev: false,
    });

    try {
      const res = await app.inject({ method: 'GET', url: '/api/health' });
      expect(res.statusCode).toBe(200);
      expect(res.json()).toEqual({ ok: true, mode: 'mock' });
    } finally {
      await app.close();
      dbCtx.close();
    }
  });
});
