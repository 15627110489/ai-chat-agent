import crypto from 'node:crypto';
import type {
  Message,
  MessagePart,
  MessageUsage,
  SessionCreate,
  SessionDetail,
  SessionSummary,
  SessionUpdate,
} from '@app/contracts';
import {
  ErrorCode,
  MessagePartSchema,
  MessageSchema,
  SessionDetailSchema,
  SessionSummarySchema,
  UsageSchema,
} from '@app/contracts';
import { asc, desc, eq } from 'drizzle-orm';
import { z } from 'zod';
import type { AppDb } from '../db/client.js';
import { messages, sessions } from '../db/schema.js';
import { AppError } from '../http/errors.js';

const PartsArraySchema = z.array(MessagePartSchema);

function toSessionSummary(row: typeof sessions.$inferSelect): SessionSummary {
  return SessionSummarySchema.parse({
    id: row.id,
    title: row.title,
    project_id: row.projectId,
    provider_id: row.providerId,
    model: row.model,
    system_prompt: row.systemPrompt,
    sandbox_mode: row.sandboxMode,
    reasoning_effort: row.reasoningEffort,
    active_leaf_id: row.activeLeafId,
    codex_thread_id: row.codexThreadId,
    compacted_summary: row.compactedSummary,
    is_pinned: row.isPinned === 1,
    is_archived: row.isArchived === 1,
    created_at: row.createdAt,
    updated_at: row.updatedAt,
  });
}

function toMessage(row: typeof messages.$inferSelect): Message {
  let parts: MessagePart[] = [];
  try {
    const parsed = PartsArraySchema.safeParse(JSON.parse(row.partsJson));
    if (parsed.success) {
      parts = parsed.data;
    }
  } catch {
    parts = [];
  }

  let usage: MessageUsage | undefined;
  if (row.usageJson) {
    try {
      const parsed = UsageSchema.safeParse(JSON.parse(row.usageJson));
      if (parsed.success) {
        usage = parsed.data;
      }
    } catch {
      usage = undefined;
    }
  }

  return MessageSchema.parse({
    id: row.id,
    session_id: row.sessionId,
    parent_id: row.parentId,
    role: row.role,
    parts,
    provider_id: row.providerId,
    model: row.model,
    model_id: row.modelId ?? row.model ?? null,
    usage,
    turn_id: row.turnId,
    created_at: row.createdAt,
  });
}

export class SessionsService {
  private readonly db: AppDb;

  constructor(db: AppDb) {
    this.db = db;
  }

  list(): SessionSummary[] {
    const rows = this.db
      .select()
      .from(sessions)
      .orderBy(desc(sessions.isPinned), desc(sessions.updatedAt))
      .all();
    return rows.map(toSessionSummary);
  }

  getRow(id: string): typeof sessions.$inferSelect | null {
    return this.db.select().from(sessions).where(eq(sessions.id, id)).get() ?? null;
  }

  getMessages(sessionId: string): Message[] {
    const rows = this.db
      .select()
      .from(messages)
      .where(eq(messages.sessionId, sessionId))
      .orderBy(asc(messages.createdAt), asc(messages.id))
      .all();
    return rows.map(toMessage);
  }

  getDetail(id: string): SessionDetail {
    const row = this.getRow(id);
    if (!row) {
      throw new AppError(ErrorCode.SESSION_NOT_FOUND, `Session ${id} not found`, 404);
    }
    return SessionDetailSchema.parse({
      ...toSessionSummary(row),
      messages: this.getMessages(id),
    });
  }

  create(input: SessionCreate): SessionSummary {
    const now = new Date().toISOString();
    const id = `sess_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    this.db
      .insert(sessions)
      .values({
        id,
        title: input.title,
        projectId: input.project_id ?? null,
        providerId: input.provider_id ?? null,
        model: input.model ?? null,
        systemPrompt: input.system_prompt,
        sandboxMode: input.sandbox_mode,
        reasoningEffort: input.reasoning_effort,
        createdAt: now,
        updatedAt: now,
      })
      .run();
    const created = this.getRow(id);
    if (!created) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read created session', 500);
    }
    return toSessionSummary(created);
  }

  update(id: string, input: SessionUpdate): SessionSummary {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.SESSION_NOT_FOUND, `Session ${id} not found`, 404);
    }
    const leafChanged =
      input.active_leaf_id !== undefined && input.active_leaf_id !== existing.activeLeafId;
    const now = new Date().toISOString();
    this.db
      .update(sessions)
      .set({
        title: input.title ?? existing.title,
        projectId: input.project_id !== undefined ? input.project_id : existing.projectId,
        providerId: input.provider_id !== undefined ? input.provider_id : existing.providerId,
        model: input.model !== undefined ? input.model : existing.model,
        systemPrompt: input.system_prompt ?? existing.systemPrompt,
        sandboxMode: input.sandbox_mode ?? existing.sandboxMode,
        reasoningEffort: input.reasoning_effort ?? existing.reasoningEffort,
        activeLeafId:
          input.active_leaf_id !== undefined ? input.active_leaf_id : existing.activeLeafId,
        // Strategy A: switching branches forces a fresh Codex thread on the next turn.
        codexThreadId: leafChanged ? null : existing.codexThreadId,
        isPinned: input.is_pinned !== undefined ? (input.is_pinned ? 1 : 0) : existing.isPinned,
        isArchived:
          input.is_archived !== undefined ? (input.is_archived ? 1 : 0) : existing.isArchived,
        updatedAt: now,
      })
      .where(eq(sessions.id, id))
      .run();

    const updated = this.getRow(id);
    if (!updated) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read updated session', 500);
    }
    return toSessionSummary(updated);
  }

  insertMessage(input: {
    sessionId: string;
    parentId: string | null;
    role: 'user' | 'assistant' | 'system';
    parts: MessagePart[];
    providerId?: string | null;
    model?: string | null;
    modelId?: string | null;
    usage?: MessageUsage;
    turnId?: string | null;
  }): Message {
    const id = `msg_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const now = new Date().toISOString();
    this.db
      .insert(messages)
      .values({
        id,
        sessionId: input.sessionId,
        parentId: input.parentId,
        role: input.role,
        partsJson: JSON.stringify(input.parts),
        providerId: input.providerId ?? null,
        model: input.model ?? null,
        modelId: input.modelId ?? input.model ?? null,
        usageJson: input.usage ? JSON.stringify(input.usage) : null,
        turnId: input.turnId ?? null,
        createdAt: now,
      })
      .run();

    const row = this.db.select().from(messages).where(eq(messages.id, id)).get();
    if (!row) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read inserted message', 500);
    }
    return toMessage(row);
  }

  setTurnState(id: string, patch: { activeLeafId?: string | null; codexThreadId?: string | null; title?: string }): void {
    const existing = this.getRow(id);
    if (!existing) {
      return;
    }
    this.db
      .update(sessions)
      .set({
        activeLeafId: patch.activeLeafId !== undefined ? patch.activeLeafId : existing.activeLeafId,
        codexThreadId: patch.codexThreadId !== undefined ? patch.codexThreadId : existing.codexThreadId,
        title: patch.title ?? existing.title,
        updatedAt: new Date().toISOString(),
      })
      .where(eq(sessions.id, id))
      .run();
  }

  delete(id: string): void {
    const existing = this.getRow(id);
    if (!existing) {
      throw new AppError(ErrorCode.SESSION_NOT_FOUND, `Session ${id} not found`, 404);
    }
    this.db.delete(sessions).where(eq(sessions.id, id)).run();
  }
}
