import crypto from 'node:crypto';
import type {
  McpProbeResult,
  McpServer,
  McpServerCreate,
  McpServerUpdate,
} from '@app/contracts';
import { ErrorCode, McpProbeResultSchema, McpServerSchema } from '@app/contracts';
import { desc, eq, sql } from 'drizzle-orm';
import type { AppDb } from '../../core/db/client.js';
import type { EngineMcpServerConfig } from '../../core/engine/types.js';
import { AppError } from '../../core/http/errors.js';
import { MCP_DDL, mcpServers } from './schema.js';

const MASK = '****';

function parseStringArray(raw: string): string[] {
  try {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((item): item is string => typeof item === 'string') : [];
  } catch {
    return [];
  }
}

function parseStringRecord(raw: string): Record<string, string> {
  try {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return {};
    }
    const out: Record<string, string> = {};
    for (const [key, value] of Object.entries(parsed)) {
      if (typeof value === 'string') {
        out[key] = value;
      }
    }
    return out;
  } catch {
    return {};
  }
}

function maskRecord(record: Record<string, string>): Record<string, string> {
  const masked: Record<string, string> = {};
  for (const [key, value] of Object.entries(record)) {
    masked[key] = value ? MASK : '';
  }
  return masked;
}

function mergeSecretRecord(
  existing: Record<string, string>,
  patch: Record<string, string> | undefined,
): Record<string, string> {
  if (!patch) {
    return existing;
  }
  const next: Record<string, string> = {};
  for (const [key, value] of Object.entries(patch)) {
    const trimmedKey = key.trim();
    if (!trimmedKey) {
      continue;
    }
    if (!value || value === MASK) {
      if (existing[trimmedKey] !== undefined) {
        next[trimmedKey] = existing[trimmedKey];
      }
    } else {
      next[trimmedKey] = value;
    }
  }
  return next;
}

function toPublicServer(row: typeof mcpServers.$inferSelect): McpServer {
  return McpServerSchema.parse({
    id: row.id,
    name: row.name,
    transport: row.transport === 'http' ? 'http' : 'stdio',
    command: row.command,
    args: parseStringArray(row.argsJson),
    url: row.url,
    headers: maskRecord(parseStringRecord(row.headersJson)),
    env: maskRecord(parseStringRecord(row.envJson)),
    is_enabled: row.isEnabled === 1,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  });
}

export class McpService {
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
    for (const stmt of MCP_DDL) {
      this.db.run(sql.raw(stmt));
    }
  }

  list(): McpServer[] {
    const rows = this.db.select().from(mcpServers).orderBy(desc(mcpServers.updatedAt)).all();
    return rows.map(toPublicServer);
  }

  getRow(id: string): typeof mcpServers.$inferSelect | null {
    return this.db.select().from(mcpServers).where(eq(mcpServers.id, id)).get() ?? null;
  }

  create(input: McpServerCreate): McpServer {
    if (input.transport === 'stdio' && !input.command.trim()) {
      throw new AppError(ErrorCode.PLUGIN_FAILED, 'stdio 模式必须填写 command', 400);
    }
    if (input.transport === 'http' && !input.url.trim()) {
      throw new AppError(ErrorCode.PLUGIN_FAILED, 'http 模式必须填写 url', 400);
    }
    const now = new Date().toISOString();
    const id = `mcp_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    this.db
      .insert(mcpServers)
      .values({
        id,
        name: input.name.trim(),
        transport: input.transport,
        command: input.command.trim(),
        argsJson: JSON.stringify(input.args),
        url: input.url.trim(),
        headersJson: JSON.stringify(input.headers),
        envJson: JSON.stringify(input.env),
        isEnabled: input.is_enabled ? 1 : 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    const created = this.getRow(id);
    if (!created) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read created MCP server', 500);
    }
    return toPublicServer(created);
  }

  update(id: string, input: McpServerUpdate): McpServer {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `MCP server ${id} not found`, 404);
    }
    const nextHeaders = mergeSecretRecord(parseStringRecord(existing.headersJson), input.headers);
    const nextEnv = mergeSecretRecord(parseStringRecord(existing.envJson), input.env);

    this.db
      .update(mcpServers)
      .set({
        name: input.name !== undefined ? input.name.trim() : existing.name,
        transport: input.transport ?? existing.transport,
        command: input.command !== undefined ? input.command.trim() : existing.command,
        argsJson: input.args !== undefined ? JSON.stringify(input.args) : existing.argsJson,
        url: input.url !== undefined ? input.url.trim() : existing.url,
        headersJson: JSON.stringify(nextHeaders),
        envJson: JSON.stringify(nextEnv),
        isEnabled: input.is_enabled !== undefined ? (input.is_enabled ? 1 : 0) : existing.isEnabled,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(mcpServers.id, id))
      .run();
    const updated = this.getRow(id);
    if (!updated) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read updated MCP server', 500);
    }
    return toPublicServer(updated);
  }

  delete(id: string): void {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `MCP server ${id} not found`, 404);
    }
    this.db.delete(mcpServers).where(eq(mcpServers.id, id)).run();
  }

  getEnabledEngineConfigs(): EngineMcpServerConfig[] {
    const rows = this.db.select().from(mcpServers).where(eq(mcpServers.isEnabled, 1)).all();
    return rows.map((row) => {
      if (row.transport === 'http') {
        return {
          id: row.id,
          transport: 'http' as const,
          url: row.url,
          headers: parseStringRecord(row.headersJson),
        };
      }
      return {
        id: row.id,
        transport: 'stdio' as const,
        command: row.command,
        args: parseStringArray(row.argsJson),
        env: parseStringRecord(row.envJson),
      };
    });
  }

  async probe(id: string): Promise<McpProbeResult> {
    const row = this.getRow(id);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `MCP server ${id} not found`, 404);
    }
    const startedAt = Date.now();
    if (row.transport === 'stdio') {
      const ok = row.command.trim().length > 0;
      return McpProbeResultSchema.parse({
        ok,
        transport: 'stdio',
        latency_ms: Date.now() - startedAt,
        message: ok ? `stdio 命令已配置: ${row.command}` : '缺少 stdio 启动命令',
      });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(row.url);
    } catch {
      return McpProbeResultSchema.parse({
        ok: false,
        transport: 'http',
        latency_ms: Date.now() - startedAt,
        message: '无效的 HTTP URL',
      });
    }
    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return McpProbeResultSchema.parse({
        ok: false,
        transport: 'http',
        latency_ms: Date.now() - startedAt,
        message: '仅支持 http/https 协议',
      });
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3000);
    try {
      const response = await fetch(parsedUrl.toString(), {
        method: 'GET',
        headers: parseStringRecord(row.headersJson),
        signal: controller.signal,
      });
      return McpProbeResultSchema.parse({
        ok: response.status < 500,
        transport: 'http',
        latency_ms: Date.now() - startedAt,
        message: `HTTP ${response.status} 可达`,
      });
    } catch (error) {
      return McpProbeResultSchema.parse({
        ok: false,
        transport: 'http',
        latency_ms: Date.now() - startedAt,
        message: error instanceof Error ? error.message : '连接失败',
      });
    } finally {
      clearTimeout(timer);
    }
  }
}
