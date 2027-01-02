import crypto from 'node:crypto';
import type { Memory, MemoryCreate, MemoryUpdate } from '@app/contracts';
import { ErrorCode, MemorySchema } from '@app/contracts';
import { and, desc, eq, isNull, or, sql } from 'drizzle-orm';
import type { AppDb } from '../../core/db/client.js';
import { AppError } from '../../core/http/errors.js';
import { MEMORIES_DDL, memories } from './schema.js';

function toMemory(row: typeof memories.$inferSelect): Memory {
  return MemorySchema.parse({
    id: row.id,
    content: row.content,
    category: row.category,
    project_id: row.projectId,
    is_pinned: row.isPinned === 1,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  });
}

export class MemoryService {
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
    for (const stmt of MEMORIES_DDL) {
      this.db.run(sql.raw(stmt));
    }
  }

  list(projectId?: string | null): Memory[] {
    const query = this.db.select().from(memories);
    const rows =
      projectId !== undefined
        ? projectId
          ? query.where(eq(memories.projectId, projectId)).orderBy(desc(memories.isPinned), desc(memories.updatedAt)).all()
          : query.where(isNull(memories.projectId)).orderBy(desc(memories.isPinned), desc(memories.updatedAt)).all()
        : query.orderBy(desc(memories.isPinned), desc(memories.updatedAt)).all();
    return rows.map(toMemory);
  }

  getRow(id: string): typeof memories.$inferSelect | null {
    return this.db.select().from(memories).where(eq(memories.id, id)).get() ?? null;
  }

  getById(id: string): Memory {
    const row = this.getRow(id);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Memory ${id} not found`, 404);
    }
    return toMemory(row);
  }

  create(input: MemoryCreate): Memory {
    const now = new Date().toISOString();
    const id = `mem_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    this.db
      .insert(memories)
      .values({
        id,
        content: input.content.trim(),
        category: input.category,
        projectId: input.project_id ?? null,
        isPinned: input.is_pinned ? 1 : 0,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    return this.getById(id);
  }

  update(id: string, input: MemoryUpdate): Memory {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `Memory ${id} not found`, 404);
    }
    this.db
      .update(memories)
      .set({
        content: input.content !== undefined ? input.content.trim() : existing.content,
        category: input.category ?? existing.category,
        projectId: input.project_id !== undefined ? input.project_id : existing.projectId,
        isPinned: input.is_pinned !== undefined ? (input.is_pinned ? 1 : 0) : existing.isPinned,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(memories.id, id))
      .run();
    return this.getById(id);
  }

  delete(id: string): void {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.NOT_FOUND, `Memory ${id} not found`, 404);
    }
    this.db.delete(memories).where(eq(memories.id, id)).run();
  }

  getPinnedForContext(projectId?: string | null, limit = 15): Memory[] {
    const scope = projectId
      ? or(isNull(memories.projectId), eq(memories.projectId, projectId))
      : isNull(memories.projectId);
    const rows = this.db
      .select()
      .from(memories)
      .where(and(eq(memories.isPinned, 1), scope))
      .orderBy(desc(memories.updatedAt), desc(memories.id))
      .limit(Math.max(1, Math.min(limit, 15)))
      .all();
    return rows.map(toMemory);
  }

  buildMemoryContext(input: { projectId?: string | null; temporaryChat?: boolean }): string | null {
    if (input.temporaryChat) {
      return null;
    }
    const pinned = this.getPinnedForContext(input.projectId, 15);
    if (pinned.length === 0) {
      return null;
    }
    const lines = pinned.map((item) => `- [${item.category}] ${item.content}`);
    return `[长期记忆]\n${lines.join('\n')}`;
  }
}
