import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { describe, expect, it } from 'vitest';
import { createDb, ensureMessageModelIdColumn } from '../db/client.js';
import { MockAgentEngine } from '../engine/mockEngine.js';
import { buildServer } from '../http/server.js';

describe('models endpoint, model_id persistence, and idempotent migration', () => {
  it('migrates legacy messages table without model_id safely', () => {
    const sqlite = new Database(':memory:');
    try {
      sqlite.exec(`
        CREATE TABLE messages (
          id TEXT PRIMARY KEY,
          session_id TEXT NOT NULL,
          role TEXT NOT NULL,
          model TEXT
        )
      `);
      ensureMessageModelIdColumn(sqlite);
      ensureMessageModelIdColumn(sqlite);
      const cols = sqlite.pragma('table_info(messages)') as Array<{ name: string }>;
      expect(cols.some((c) => c.name === 'model_id')).toBe(true);
    } finally {
      sqlite.close();
    }
  });

  it('aggregates provider models without leaking keys and persists per-turn model_id', async () => {
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(0),
      mode: 'mock',
      uploadsDir: path.join(os.tmpdir(), 'ai-chat-models-test'),
      logFilePath: null,
      isDev: false,
    });

    try {
      await app.inject({
        method: 'POST',
        url: '/api/providers',
        payload: {
          name: 'OpenAI Proxy',
          base_url: 'https://example.com/v1',
          api_key: 'sk-super-secret-do-not-leak',
          models: ['gpt-5.4'],
          is_default: true,
          is_enabled: true,
        },
      });

      const modelsRes = await app.inject({ method: 'GET', url: '/api/providers/models' });
      expect(modelsRes.statusCode).toBe(200);
      expect(modelsRes.body).not.toContain('sk-super-secret');
      const modelsPayload = modelsRes.json() as {
        default_model: string | null;
        models: Array<{ id: string }>;
      };
      expect(modelsPayload.default_model).toBe('gpt-5.4');
      expect(modelsPayload.models.some((m) => m.id === 'gpt-5.4')).toBe(true);
      expect(modelsPayload.models.some((m) => m.id === 'mock-default')).toBe(true);

      const sessRes = await app.inject({ method: 'POST', url: '/api/sessions', payload: {} });
      const sessionId = (sessRes.json() as { id: string }).id;

      await app.inject({
        method: 'POST',
        url: `/api/sessions/${sessionId}/chat`,
        payload: { content: 'hello', model: 'gpt-5.4' },
      });

      const detailRes = await app.inject({ method: 'GET', url: `/api/sessions/${sessionId}` });
      const detail = detailRes.json() as {
        messages: Array<{ role: string; model_id?: string | null }>;
      };
      const assistant = detail.messages.find((m) => m.role === 'assistant');
      expect(assistant?.model_id).toBe('gpt-5.4');
    } finally {
      await app.close();
      dbCtx.close();
    }
  });
});
