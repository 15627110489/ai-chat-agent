import { exec } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ErrorCode } from '@app/contracts';
import { AppError } from '../../core/http/errors.js';

const MAX_OUTPUT_BYTES = 128 * 1024;
const MAX_TIMEOUT_MS = 15_000;

export interface TerminalExecResult {
  exitCode: number;
  stdout: string;
  stderr: string;
  durationMs: number;
  cwd: string;
}

export async function runProjectCommand(input: {
  workspacePath: string;
  command: string;
  sandboxMode: string;
  timeoutMs?: number;
}): Promise<TerminalExecResult> {
  if (input.sandboxMode === 'read_only') {
    throw new AppError(
      ErrorCode.PROJECT_FAILED,
      '只读沙盒模式下禁止执行终端命令，请先切换为工作区可写或完全访问',
      403,
    );
  }
  const trimmedRoot = input.workspacePath.trim();
  if (!trimmedRoot) {
    throw new AppError(ErrorCode.PROJECT_FAILED, '当前项目尚未绑定工作区目录', 400);
  }
  const cwd = path.resolve(trimmedRoot);
  try {
    if (!fs.statSync(cwd).isDirectory()) {
      throw new AppError(ErrorCode.PROJECT_FAILED, '绑定的工作区不是有效目录', 400);
    }
  } catch (error) {
    if (error instanceof AppError) throw error;
    throw new AppError(ErrorCode.PROJECT_FAILED, '绑定的工作区目录不存在', 400);
  }

  const command = input.command.trim();
  if (!command) {
    throw new AppError(ErrorCode.VALIDATION_FAILED, '命令不能为空', 400);
  }

  const timeout = Math.max(500, Math.min(input.timeoutMs ?? MAX_TIMEOUT_MS, MAX_TIMEOUT_MS));
  const startedAt = Date.now();

  return await new Promise<TerminalExecResult>((resolve) => {
    exec(
      command,
      {
        cwd,
        timeout,
        maxBuffer: MAX_OUTPUT_BYTES,
        windowsHide: true,
      },
      (error, stdout, stderr) => {
        const truncate = (s: string) =>
          s.length > MAX_OUTPUT_BYTES ? `${s.slice(0, MAX_OUTPUT_BYTES)}\n...[output truncated]` : s;
        const exitCode =
          error && typeof error.code === 'number' ? error.code : error ? 1 : 0;
        resolve({
          exitCode,
          stdout: truncate(String(stdout ?? '')),
          stderr: truncate(String(stderr ?? (error && !stderr ? error.message : ''))),
          durationMs: Date.now() - startedAt,
          cwd,
        });
      },
    );
  });
}
