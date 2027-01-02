import { SandboxModeSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import { z } from 'zod';
import { runProjectCommand } from './service.js';

const ExecBodySchema = z.object({
  command: z.string().min(1).max(2000),
  sandbox_mode: SandboxModeSchema.default('workspace_write'),
  timeoutMs: z.number().int().positive().max(15_000).optional(),
});

export function registerTerminalRoutes(
  app: FastifyInstance,
  resolveWorkspacePath: (projectId: string) => string,
): void {
  app.post<{ Params: { id: string } }>('/api/projects/:id/terminal/exec', async (request, reply) => {
    const body = ExecBodySchema.parse(request.body ?? {});
    const workspacePath = resolveWorkspacePath(request.params.id);
    const result = await runProjectCommand({
      workspacePath,
      command: body.command,
      sandboxMode: body.sandbox_mode,
      timeoutMs: body.timeoutMs,
    });
    return reply.send(result);
  });
}
