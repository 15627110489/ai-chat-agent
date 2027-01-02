import path from 'node:path';
import { createDb } from './core/db/client.js';
import { CodexSdkEngine } from './core/engine/codexEngine.js';
import { MockAgentEngine } from './core/engine/mockEngine.js';
import { buildServer } from './core/http/server.js';

async function main(): Promise<void> {
  const isMock = process.env.MOCK_ENGINE === '1';
  const port = Number(process.env.PORT ?? '8000');
  const host = process.env.HOST ?? '127.0.0.1';
  const dataDir = path.resolve(process.env.DATA_DIR ?? path.join(process.cwd(), 'data'));
  const dbPath = process.env.DB_PATH ?? path.join(dataDir, 'app.db');
  const uploadsDir = path.join(dataDir, 'uploads');
  const logFilePath = path.join(dataDir, 'logs', 'dev.jsonl');
  const isDev = process.env.NODE_ENV !== 'production';

  const dbCtx = createDb(dbPath);
  const engine = isMock ? new MockAgentEngine() : new CodexSdkEngine();
  const app = await buildServer({
    db: dbCtx.db,
    engine,
    mode: isMock ? 'mock' : 'codex',
    uploadsDir,
    logFilePath,
    isDev,
    desktopAuthToken: isMock ? undefined : process.env.DESKTOP_AUTH_TOKEN,
  });

  const shutdown = async () => {
    await app.close();
    dbCtx.close();
    process.exit(0);
  };
  process.on('SIGINT', () => void shutdown());
  process.on('SIGTERM', () => void shutdown());

  await app.listen({ host, port });
  console.log(`[server] listening on http://${host}:${port} (mode=${isMock ? 'mock' : 'codex'})`);
}

main().catch((error: unknown) => {
  console.error('[server] fatal startup error:', error);
  process.exit(1);
});
