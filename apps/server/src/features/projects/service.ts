import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type {
  Project,
  ProjectCreate,
  ProjectUpdate,
  WorkspaceFileEntry,
  WorkspaceFilesResponse,
} from '@app/contracts';
import {
  ErrorCode,
  ProjectSchema,
  WorkspaceFilesResponseSchema,
} from '@app/contracts';
import { desc, eq, sql } from 'drizzle-orm';
import type { AppDb } from '../../core/db/client.js';
import { AppError } from '../../core/http/errors.js';
import { PROJECTS_DDL, projects } from './schema.js';
import {
  IGNORED_DIRS,
  isInsideRoot,
  readWorkspaceSnippet,
  searchWorkspaceDir,
} from './workspaceFs.js';

function toProject(row: typeof projects.$inferSelect): Project {
  return ProjectSchema.parse({
    id: row.id,
    name: row.name,
    description: row.description,
    workspace_path: row.workspacePath,
    system_prompt: row.systemPrompt,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  });
}

export class ProjectsService {
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
    for (const stmt of PROJECTS_DDL) {
      this.db.run(sql.raw(stmt));
    }
  }

  list(): Project[] {
    const rows = this.db.select().from(projects).orderBy(desc(projects.updatedAt)).all();
    return rows.map(toProject);
  }

  getRow(id: string): typeof projects.$inferSelect | null {
    return this.db.select().from(projects).where(eq(projects.id, id)).get() ?? null;
  }

  getById(id: string): Project {
    const row = this.getRow(id);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Project ${id} not found`, 404);
    }
    return toProject(row);
  }

  create(input: ProjectCreate): Project {
    const now = new Date().toISOString();
    const id = `proj_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const workspacePath = input.workspace_path.trim() ? path.resolve(input.workspace_path.trim()) : '';
    this.db
      .insert(projects)
      .values({
        id,
        name: input.name.trim(),
        description: input.description.trim(),
        workspacePath,
        systemPrompt: input.system_prompt,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    return this.getById(id);
  }

  update(id: string, input: ProjectUpdate): Project {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `Project ${id} not found`, 404);
    }
    const workspacePath =
      input.workspace_path !== undefined
        ? input.workspace_path.trim()
          ? path.resolve(input.workspace_path.trim())
          : ''
        : existing.workspacePath;

    this.db
      .update(projects)
      .set({
        name: input.name !== undefined ? input.name.trim() : existing.name,
        description: input.description !== undefined ? input.description.trim() : existing.description,
        workspacePath,
        systemPrompt: input.system_prompt !== undefined ? input.system_prompt : existing.systemPrompt,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(projects.id, id))
      .run();
    return this.getById(id);
  }

  delete(id: string): void {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `Project ${id} not found`, 404);
    }
    this.db.delete(projects).where(eq(projects.id, id)).run();
  }

  resolveWorkingDirectory(projectId: string | null | undefined): string {
    if (!projectId) {
      return process.cwd();
    }
    const row = this.getRow(projectId);
    if (!row || !row.workspacePath.trim()) {
      return process.cwd();
    }
    const resolved = path.resolve(row.workspacePath.trim());
    try {
      if (fs.statSync(resolved).isDirectory()) {
        return resolved;
      }
    } catch {
      return process.cwd();
    }
    return process.cwd();
  }

  buildProjectContext(projectId: string | null | undefined): string | null {
    if (!projectId) {
      return null;
    }
    const row = this.getRow(projectId);
    if (!row) {
      return null;
    }
    const lines: string[] = [`[当前项目] ${row.name}`];
    if (row.description.trim()) {
      lines.push(`项目简介：${row.description.trim()}`);
    }
    if (row.workspacePath.trim()) {
      lines.push(`绑定工作区：${path.resolve(row.workspacePath.trim())}`);
    }
    if (row.systemPrompt.trim()) {
      lines.push(`项目指令：\n${row.systemPrompt.trim()}`);
    }
    return lines.join('\n');
  }

  listWorkspaceFiles(projectId: string, rawSubPath = ''): WorkspaceFilesResponse {
    const row = this.getRow(projectId);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Project ${projectId} not found`, 404);
    }
    const trimmedRoot = row.workspacePath.trim();
    if (!trimmedRoot) {
      return WorkspaceFilesResponseSchema.parse({
        project_id: projectId,
        sub_path: '',
        workspace_path: '',
        entries: [],
      });
    }
    const rootDir = path.resolve(trimmedRoot);
    const cleanedSub = rawSubPath.trim();
    if (cleanedSub && path.isAbsolute(cleanedSub)) {
      throw new AppError(ErrorCode.PATH_TRAVERSAL, '非法绝对路径，已拒绝访问', 403);
    }
    const targetDir = cleanedSub ? path.resolve(rootDir, cleanedSub) : rootDir;
    if (!isInsideRoot(rootDir, targetDir)) {
      throw new AppError(ErrorCode.PATH_TRAVERSAL, '检测到目录穿越，已拒绝访问', 403);
    }

    let stats: fs.Stats;
    try {
      stats = fs.statSync(targetDir);
    } catch {
      throw new AppError(ErrorCode.PROJECT_FAILED, '工作区目录不存在或无法访问', 404);
    }
    if (!stats.isDirectory()) {
      throw new AppError(ErrorCode.PROJECT_FAILED, '目标路径不是目录', 400);
    }

    const entries: WorkspaceFileEntry[] = [];
    for (const dirent of fs.readdirSync(targetDir, { withFileTypes: true })) {
      if (dirent.isDirectory() && IGNORED_DIRS.has(dirent.name)) {
        continue;
      }
      const absEntry = path.resolve(targetDir, dirent.name);
      if (!isInsideRoot(rootDir, absEntry)) {
        continue;
      }
      let sizeBytes = 0;
      if (!dirent.isDirectory()) {
        try {
          sizeBytes = fs.statSync(absEntry).size;
        } catch {
          sizeBytes = 0;
        }
      }
      const relPath = path.relative(rootDir, absEntry).split(path.sep).join('/');
      entries.push({
        name: dirent.name,
        path: relPath,
        is_directory: dirent.isDirectory(),
        size_bytes: sizeBytes,
      });
    }

    entries.sort((a, b) => {
      if (a.is_directory !== b.is_directory) {
        return a.is_directory ? -1 : 1;
      }
      return a.name.localeCompare(b.name);
    });

    const normalizedSub = path.relative(rootDir, targetDir).split(path.sep).join('/');
    return WorkspaceFilesResponseSchema.parse({
      project_id: projectId,
      sub_path: normalizedSub === '.' ? '' : normalizedSub,
      workspace_path: rootDir,
      entries,
    });
  }

  searchWorkspaceFiles(projectId: string, query: string, limit = 30): WorkspaceFilesResponse {
    const row = this.getRow(projectId);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Project ${projectId} not found`, 404);
    }
    return searchWorkspaceDir(projectId, row.workspacePath, query, limit);
  }

  readWorkspaceFileSnippet(
    projectId: string,
    rawRelPath: string,
    maxBytes = 64 * 1024,
  ): { path: string; content: string; truncated: boolean } {
    const row = this.getRow(projectId);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Project ${projectId} not found`, 404);
    }
    return readWorkspaceSnippet(row.workspacePath, rawRelPath, maxBytes);
  }
}
