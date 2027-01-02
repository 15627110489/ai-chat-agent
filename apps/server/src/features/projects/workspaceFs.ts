import fs from 'node:fs';
import path from 'node:path';
import type { WorkspaceFileEntry, WorkspaceFilesResponse } from '@app/contracts';
import { ErrorCode, WorkspaceFilesResponseSchema } from '@app/contracts';
import { AppError } from '../../core/http/errors.js';

export const IGNORED_DIRS = new Set(['.git', 'node_modules', '.next', 'dist', '.artifacts']);

export function isInsideRoot(root: string, target: string): boolean {
  const normalizedRoot = path.resolve(root);
  const normalizedTarget = path.resolve(target);
  const prefix = normalizedRoot.endsWith(path.sep) ? normalizedRoot : `${normalizedRoot}${path.sep}`;
  const isWin = process.platform === 'win32';
  const a = isWin ? normalizedTarget.toLowerCase() : normalizedTarget;
  const b = isWin ? normalizedRoot.toLowerCase() : normalizedRoot;
  const p = isWin ? prefix.toLowerCase() : prefix;
  return a === b || a.startsWith(p);
}

export function searchWorkspaceDir(
  projectId: string,
  workspacePath: string,
  query: string,
  limit = 30,
): WorkspaceFilesResponse {
  const trimmedRoot = workspacePath.trim();
  if (!trimmedRoot) {
    return WorkspaceFilesResponseSchema.parse({
      project_id: projectId,
      sub_path: '',
      workspace_path: '',
      entries: [],
    });
  }
  const rootDir = path.resolve(trimmedRoot);
  const needle = query.trim().toLowerCase();
  const maxItems = Math.max(1, Math.min(limit, 100));
  const results: WorkspaceFileEntry[] = [];

  const walk = (dir: string): void => {
    if (results.length >= maxItems) return;
    let dirents: fs.Dirent[];
    try {
      dirents = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const dirent of dirents) {
      if (results.length >= maxItems) return;
      if (dirent.isDirectory() && IGNORED_DIRS.has(dirent.name)) {
        continue;
      }
      const absPath = path.resolve(dir, dirent.name);
      if (!isInsideRoot(rootDir, absPath)) continue;
      const relPath = path.relative(rootDir, absPath).split(path.sep).join('/');
      if (dirent.isDirectory()) {
        walk(absPath);
        continue;
      }
      if (!needle || relPath.toLowerCase().includes(needle)) {
        let sizeBytes = 0;
        try {
          sizeBytes = fs.statSync(absPath).size;
        } catch {
          sizeBytes = 0;
        }
        results.push({
          name: dirent.name,
          path: relPath,
          is_directory: false,
          size_bytes: sizeBytes,
        });
      }
    }
  };

  walk(rootDir);
  return WorkspaceFilesResponseSchema.parse({
    project_id: projectId,
    sub_path: '',
    workspace_path: rootDir,
    entries: results,
  });
}

export function readWorkspaceSnippet(
  workspacePath: string,
  rawRelPath: string,
  maxBytes = 64 * 1024,
): { path: string; content: string; truncated: boolean } {
  const trimmedRoot = workspacePath.trim();
  if (!trimmedRoot) {
    throw new AppError(ErrorCode.PROJECT_FAILED, '项目未绑定工作区目录', 400);
  }
  const rootDir = path.resolve(trimmedRoot);
  const rel = rawRelPath.trim();
  if (!rel || path.isAbsolute(rel)) {
    throw new AppError(ErrorCode.PATH_TRAVERSAL, '非法文件路径，已拒绝访问', 403);
  }
  const targetPath = path.resolve(rootDir, rel);
  if (!isInsideRoot(rootDir, targetPath)) {
    throw new AppError(ErrorCode.PATH_TRAVERSAL, '检测到目录穿越，已拒绝访问', 403);
  }
  let stats: fs.Stats;
  try {
    stats = fs.statSync(targetPath);
  } catch {
    throw new AppError(ErrorCode.NOT_FOUND, '文件不存在', 404);
  }
  if (!stats.isFile()) {
    throw new AppError(ErrorCode.PROJECT_FAILED, '目标不是普通文件', 400);
  }
  const buffer = fs.readFileSync(targetPath);
  const truncated = buffer.length > maxBytes;
  const content = (truncated ? buffer.subarray(0, maxBytes) : buffer).toString('utf8');
  return {
    path: path.relative(rootDir, targetPath).split(path.sep).join('/'),
    content,
    truncated,
  };
}
