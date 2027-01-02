import path from 'node:path';
import { defineConfig } from '@playwright/test';

const portOffset = Number(process.env.E2E_PORT_OFFSET ?? '0');
const serverPort = Number(process.env.E2E_SERVER_PORT ?? String(18000 + portOffset));
const webPort = Number(process.env.E2E_WEB_PORT ?? String(15173 + portOffset));
const runTag = portOffset > 0 ? `e2e-data-${portOffset}` : 'e2e-data';
const e2eDataDir = path.resolve(process.cwd(), '.artifacts', runTag);

export default defineConfig({
  testDir: './e2e',
  fullyParallel: false,
  workers: 1,
  retries: 0,
  timeout: 45_000,
  expect: {
    timeout: 10_000,
  },
  reporter: [
    ['list'],
    ['json', { outputFile: '.artifacts/playwright-results.json' }],
    ['html', { open: 'never', outputFolder: '.artifacts/playwright-report' }],
  ],
  outputDir: '.artifacts/test-results',
  use: {
    baseURL: `http://127.0.0.1:${webPort}`,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  webServer: [
    {
      command: 'pnpm --filter @app/server dev',
      url: `http://127.0.0.1:${serverPort}/api/health`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        MOCK_ENGINE: '1',
        HOST: '127.0.0.1',
        PORT: String(serverPort),
        DATA_DIR: e2eDataDir,
        DB_PATH: path.join(e2eDataDir, `e2e-${Date.now()}.db`),
      },
    },
    {
      command: 'pnpm --filter @app/web dev',
      url: `http://127.0.0.1:${webPort}`,
      reuseExistingServer: false,
      timeout: 30_000,
      env: {
        ...process.env,
        WEB_PORT: String(webPort),
        API_PROXY_TARGET: `http://127.0.0.1:${serverPort}`,
      },
    },
  ],
});
