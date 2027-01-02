import os from 'node:os';
import path from 'node:path';
import { ErrorCode } from '@app/contracts';
import { describe, expect, it } from 'vitest';
import { createDb } from '../db/client.js';
import { MockAgentEngine } from '../engine/mockEngine.js';
import { buildServer } from './server.js';

describe('X-Desktop-Token server security', () => {
  it('enforces X-Desktop-Token on /api/* except /api/health when mode is codex', async () => {
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(),
      mode: 'codex',
      uploadsDir: path.join(os.tmpdir(), 'ai-chat-auth-test'),
      logFilePath: null,
      isDev: false,
      desktopAuthToken: 'secret-desktop-token-123456',
    });

    try {
      const health = await app.inject({ method: 'GET', url: '/api/health' });
      expect(health.statusCode).toBe(200);

      const missing = await app.inject({ method: 'GET', url: '/api/sessions' });
      expect(missing.statusCode).toBe(401);
      expect(missing.json().code).toBe(ErrorCode.UNAUTHORIZED);

      const wrong = await app.inject({
        method: 'GET',
        url: '/api/sessions',
        headers: { 'x-desktop-token': 'wrong-token' },
      });
      expect(wrong.statusCode).toBe(401);
      expect(wrong.json().code).toBe(ErrorCode.UNAUTHORIZED);

      const valid = await app.inject({
        method: 'GET',
        url: '/api/sessions',
        headers: { 'x-desktop-token': 'secret-desktop-token-123456' },
      });
      expect(valid.statusCode).toBe(200);
    } finally {
      await app.close();
      dbCtx.close();
    }
  });

  it('bypasses X-Desktop-Token enforcement when mode is mock', async () => {
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(),
      mode: 'mock',
      uploadsDir: path.join(os.tmpdir(), 'ai-chat-auth-mock'),
      logFilePath: null,
      isDev: false,
      desktopAuthToken: 'ignored-in-mock',
    });

    try {
      const res = await app.inject({ method: 'GET', url: '/api/sessions' });
      expect(res.statusCode).toBe(200);
    } finally {
      await app.close();
      dbCtx.close();
    }
  });
});
