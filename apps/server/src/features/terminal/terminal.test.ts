import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { runProjectCommand } from './service.js';

describe('terminal feature execution guard', () => {
  it('rejects read_only mode and unbound project workspaces', async () => {
    await expect(
      runProjectCommand({
        workspacePath: os.tmpdir(),
        command: 'echo hi',
        sandboxMode: 'read_only',
      }),
    ).rejects.toMatchObject({ statusCode: 403 });

    await expect(
      runProjectCommand({
        workspacePath: '',
        command: 'echo hi',
        sandboxMode: 'workspace_write',
      }),
    ).rejects.toMatchObject({ statusCode: 400 });
  });

  it('executes commands inside the bound project cwd', async () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-term-'));
    try {
      const res = await runProjectCommand({
        workspacePath: dir,
        command: 'node -e "console.log(process.cwd())"',
        sandboxMode: 'workspace_write',
      });
      expect(res.exitCode).toBe(0);
      expect(path.resolve(res.stdout.trim()).toLowerCase()).toBe(path.resolve(dir).toLowerCase());
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
