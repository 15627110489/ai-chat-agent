import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { ErrorCode } from '@app/contracts';
import { afterEach, describe, expect, it } from 'vitest';
import { createDb } from '../../core/db/client.js';
import { ContextPipeline } from '../../core/context/pipeline.js';
import { ProjectsService } from './service.js';

const tempDirs: string[] = [];

function makeTempWorkspace(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ai-chat-proj-'));
  tempDirs.push(dir);
  fs.mkdirSync(path.join(dir, 'src'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'README.md'), '# hello');
  fs.writeFileSync(path.join(dir, 'src', 'index.ts'), 'export const x = 1;');
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop();
    if (dir && fs.existsSync(dir)) {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }
});

describe('ProjectsService', () => {
  it('supports CRUD and isolates context across projects', async () => {
    const ctx = createDb(':memory:');
    try {
      const service = new ProjectsService(ctx.db);
      const pipeline = new ContextPipeline();
      pipeline.register({
        id: 'feature.projects',
        priority: 30,
        contribute: (input) => service.buildProjectContext(input.projectId),
      });

      const alpha = service.create({
        name: 'Alpha',
        description: 'First project',
        workspace_path: '',
        system_prompt: 'ALPHA_SECRET_RULE',
      });
      const beta = service.create({
        name: 'Beta',
        description: 'Second project',
        workspace_path: '',
        system_prompt: 'BETA_SECRET_RULE',
      });

      expect(service.list()).toHaveLength(2);

      const alphaCtx = await pipeline.build({
        sessionId: 's1',
        projectId: alpha.id,
        systemPrompt: '',
        studyMode: false,
        canvasMode: false,
        thinkLonger: false,
        activeSkills: [],
      });
      const betaCtx = await pipeline.build({
        sessionId: 's2',
        projectId: beta.id,
        systemPrompt: '',
        studyMode: false,
        canvasMode: false,
        thinkLonger: false,
        activeSkills: [],
      });
      const noneCtx = await pipeline.build({
        sessionId: 's3',
        projectId: null,
        systemPrompt: '',
        studyMode: false,
        canvasMode: false,
        thinkLonger: false,
        activeSkills: [],
      });

      expect(alphaCtx).toContain('ALPHA_SECRET_RULE');
      expect(alphaCtx).not.toContain('BETA_SECRET_RULE');
      expect(betaCtx).toContain('BETA_SECRET_RULE');
      expect(betaCtx).not.toContain('ALPHA_SECRET_RULE');
      expect(noneCtx).toBe('');

      const updated = service.update(alpha.id, { name: 'Alpha v2' });
      expect(updated.name).toBe('Alpha v2');

      service.delete(beta.id);
      expect(service.list()).toHaveLength(1);
    } finally {
      ctx.close();
    }
  });

  it('lists workspace files and blocks path traversal with ERR_CORE_PATH_TRAVERSAL', () => {
    const ctx = createDb(':memory:');
    try {
      const workspace = makeTempWorkspace();
      const service = new ProjectsService(ctx.db);
      const project = service.create({
        name: 'WS Project',
        description: '',
        workspace_path: workspace,
        system_prompt: '',
      });

      const root = service.listWorkspaceFiles(project.id);
      expect(root.entries.map((e) => e.name)).toEqual(['src', 'README.md']);

      const nested = service.listWorkspaceFiles(project.id, 'src');
      expect(nested.entries.map((e) => e.path)).toEqual(['src/index.ts']);

      expect(() => service.listWorkspaceFiles(project.id, '../')).toThrowError(
        expect.objectContaining({ code: ErrorCode.PATH_TRAVERSAL, statusCode: 403 }),
      );
      expect(() => service.listWorkspaceFiles(project.id, path.resolve(os.tmpdir()))).toThrowError(
        expect.objectContaining({ code: ErrorCode.PATH_TRAVERSAL, statusCode: 403 }),
      );
      expect(service.resolveWorkingDirectory(project.id)).toBe(path.resolve(workspace));
    } finally {
      ctx.close();
    }
  });

  it('recursively searches files ignoring heavy dirs and caps snippet reads at 64KB', () => {
    const ctx = createDb(':memory:');
    try {
      const workspace = makeTempWorkspace();
      fs.mkdirSync(path.join(workspace, 'node_modules', 'pkg'), { recursive: true });
      fs.writeFileSync(path.join(workspace, 'node_modules', 'pkg', 'ignored.ts'), 'nope');
      fs.writeFileSync(path.join(workspace, 'big.txt'), 'A'.repeat(70 * 1024));

      const service = new ProjectsService(ctx.db);
      const project = service.create({
        name: 'Search Project',
        description: '',
        workspace_path: workspace,
        system_prompt: '',
      });

      const found = service.searchWorkspaceFiles(project.id, '.ts', 30);
      expect(found.entries.map((e) => e.path)).toEqual(['src/index.ts']);

      const big = service.readWorkspaceFileSnippet(project.id, 'big.txt');
      expect(big.truncated).toBe(true);
      expect(big.content.length).toBe(64 * 1024);

      expect(() => service.readWorkspaceFileSnippet(project.id, '../secret.txt')).toThrowError(
        expect.objectContaining({ code: ErrorCode.PATH_TRAVERSAL, statusCode: 403 }),
      );
    } finally {
      ctx.close();
    }
  });
});
