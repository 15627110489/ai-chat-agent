import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ErrorCode } from '@app/contracts';
import { describe, expect, it } from 'vitest';
import { createDb } from '../db/client.js';
import { MockAgentEngine } from '../engine/mockEngine.js';
import { buildServer } from '../http/server.js';
import { AttachmentsService } from '../services/attachmentsService.js';

describe('attachments security', () => {
  it('blocks path traversal attempts with ERR_CORE_PATH_TRAVERSAL', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-att-'));
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(0),
      mode: 'mock',
      uploadsDir: tmpDir,
      logFilePath: null,
      isDev: false,
    });

    try {
      const svc = new AttachmentsService(dbCtx.db, tmpDir);
      expect(() => svc.resolveSafePath('../../etc/passwd')).toThrowError();
      try {
        svc.resolveSafePath('..\\..\\windows\\system32\\config');
      } catch (error) {
        expect((error as { code?: string }).code).toBe(ErrorCode.PATH_TRAVERSAL);
      }

      const saved = svc.save({
        filename: 'hello.txt',
        mimeType: 'text/plain',
        buffer: Buffer.from('hello world', 'utf8'),
      });
      expect(saved.extracted_text).toBe('hello world');

      const getRes = await app.inject({ method: 'GET', url: saved.url });
      expect(getRes.statusCode).toBe(200);
      expect(getRes.body).toBe('hello world');

      const badRes = await app.inject({
        method: 'GET',
        url: '/api/attachments/..%2F..%2Fsecret/file',
      });
      expect(badRes.statusCode).toBe(403);
      expect((badRes.json() as { code: string }).code).toBe(ErrorCode.PATH_TRAVERSAL);
    } finally {
      await app.close();
      dbCtx.close();
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });
});
