import { afterEach, describe, expect, it } from 'vitest';
import { createDb } from '../db/client.js';
import { MockAgentEngine } from '../engine/mockEngine.js';
import { buildServer } from '../http/server.js';
import { resolveApiKey } from '../services/providersService.js';

describe('providers & codex status security', () => {
  const savedEnvKey = process.env.TEST_CODEX_SECRET;

  afterEach(() => {
    if (savedEnvKey === undefined) {
      delete process.env.TEST_CODEX_SECRET;
    } else {
      process.env.TEST_CODEX_SECRET = savedEnvKey;
    }
  });

  it('masks plaintext keys, supports env:VAR, and preserves key on blank update', async () => {
    process.env.TEST_CODEX_SECRET = 'resolved-super-secret';
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(0),
      mode: 'mock',
      uploadsDir: ':memory:',
      logFilePath: null,
      isDev: false,
    });

    try {
      const createRes = await app.inject({
        method: 'POST',
        url: '/api/providers',
        payload: {
          name: 'DeepSeek Custom',
          base_url: 'https://api.deepseek.com/v1',
          api_key: 'sk-1234567890abcdef',
          models: ['deepseek-chat'],
          is_default: true,
        },
      });
      expect(createRes.statusCode).toBe(201);
      const created = createRes.json() as { id: string; api_key: string; has_api_key: boolean };
      expect(created.has_api_key).toBe(true);
      expect(created.api_key).toBe('sk-****cdef');
      expect(created.api_key).not.toContain('1234567890');

      const updateBlank = await app.inject({
        method: 'PUT',
        url: `/api/providers/${created.id}`,
        payload: { name: 'DeepSeek Renamed', api_key: '' },
      });
      expect(updateBlank.statusCode).toBe(200);
      const updated = updateBlank.json() as { name: string; api_key: string; has_api_key: boolean };
      expect(updated.name).toBe('DeepSeek Renamed');
      expect(updated.has_api_key).toBe(true);
      expect(updated.api_key).toBe('sk-****cdef');

      const envRes = await app.inject({
        method: 'POST',
        url: '/api/providers',
        payload: {
          name: 'Env Provider',
          base_url: 'https://example.com/v1',
          api_key: 'env:TEST_CODEX_SECRET',
        },
      });
      expect(envRes.statusCode).toBe(201);
      const envProvider = envRes.json() as { api_key: string; has_api_key: boolean };
      expect(envProvider.api_key).toBe('env:TEST_CODEX_SECRET');
      expect(envProvider.api_key).not.toContain('resolved-super-secret');
      expect(resolveApiKey('env:TEST_CODEX_SECRET')).toBe('resolved-super-secret');
      expect(resolveApiKey('env:DOES_NOT_EXIST_XYZ')).toBe('');
    } finally {
      await app.close();
      dbCtx.close();
    }
  });

  it('never leaks email or personal account id in /api/codex/status', async () => {
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(0),
      mode: 'mock',
      uploadsDir: ':memory:',
      logFilePath: null,
      isDev: false,
    });

    try {
      const res = await app.inject({ method: 'GET', url: '/api/codex/status' });
      expect(res.statusCode).toBe(200);
      const body = res.json() as Record<string, unknown>;
      expect(body).not.toHaveProperty('email');
      expect(body).not.toHaveProperty('account_id');
      expect(body).not.toHaveProperty('accountId');
    } finally {
      await app.close();
      dbCtx.close();
    }
  });
});
