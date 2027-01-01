import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { Attachment } from '@app/contracts';
import { AttachmentSchema, ErrorCode } from '@app/contracts';
import { eq } from 'drizzle-orm';
import type { AppDb } from '../db/client.js';
import { attachments } from '../db/schema.js';
import { AppError } from '../http/errors.js';

const TEXT_EXTENSIONS = new Set([
  '.txt',
  '.md',
  '.ts',
  '.tsx',
  '.js',
  '.jsx',
  '.json',
  '.yaml',
  '.yml',
  '.css',
  '.html',
  '.csv',
  '.log',
]);

function extractTextPreview(filename: string, mimeType: string, buffer: Buffer): string {
  const ext = path.extname(filename).toLowerCase();
  const isText = mimeType.startsWith('text/') || mimeType === 'application/json' || TEXT_EXTENSIONS.has(ext);
  if (!isText) {
    return '';
  }
  return buffer.toString('utf8').slice(0, 8000);
}

function toAttachment(row: typeof attachments.$inferSelect): Attachment {
  return AttachmentSchema.parse({
    id: row.id,
    session_id: row.sessionId,
    project_id: row.projectId,
    filename: row.filename,
    mime_type: row.mimeType,
    size_bytes: row.sizeBytes,
    url: `/api/attachments/${row.id}/file`,
    extracted_text: row.extractedText,
    is_image: row.isImage === 1,
    created_at: row.createdAt,
  });
}

export class AttachmentsService {
  private readonly db: AppDb;
  private readonly uploadsDir: string;

  constructor(db: AppDb, uploadsDir: string) {
    this.db = db;
    this.uploadsDir = path.resolve(uploadsDir);
    if (uploadsDir !== ':memory:') {
      fs.mkdirSync(this.uploadsDir, { recursive: true });
    }
  }

  save(input: {
    filename: string;
    mimeType: string;
    buffer: Buffer;
    sessionId?: string | null;
    projectId?: string | null;
  }): Attachment {
    const id = `att_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const safeExt = path.extname(path.basename(input.filename)).replace(/[^a-zA-Z0-9.]/g, '');
    const storageName = `${id}${safeExt}`;
    const fullPath = this.resolveSafePath(storageName);
    fs.mkdirSync(path.dirname(fullPath), { recursive: true });
    fs.writeFileSync(fullPath, input.buffer);

    const isImage = input.mimeType.startsWith('image/');
    const extractedText = extractTextPreview(input.filename, input.mimeType, input.buffer);
    const now = new Date().toISOString();

    this.db
      .insert(attachments)
      .values({
        id,
        sessionId: input.sessionId ?? null,
        projectId: input.projectId ?? null,
        filename: path.basename(input.filename) || 'file',
        mimeType: input.mimeType || 'application/octet-stream',
        sizeBytes: input.buffer.byteLength,
        storagePath: storageName,
        extractedText,
        isImage: isImage ? 1 : 0,
        createdAt: now,
      })
      .run();

    const row = this.db.select().from(attachments).where(eq(attachments.id, id)).get();
    if (!row) {
      throw new AppError(ErrorCode.INTERNAL_ERROR, 'Failed to read saved attachment', 500);
    }
    return toAttachment(row);
  }

  getRow(id: string): typeof attachments.$inferSelect | null {
    return this.db.select().from(attachments).where(eq(attachments.id, id)).get() ?? null;
  }

  getByIds(ids: string[]): Array<typeof attachments.$inferSelect> {
    const results: Array<typeof attachments.$inferSelect> = [];
    for (const id of ids) {
      const row = this.getRow(id);
      if (row) {
        results.push(row);
      }
    }
    return results;
  }

  resolveSafePath(relativeStoragePath: string): string {
    const resolved = path.resolve(this.uploadsDir, relativeStoragePath);
    const rootWithSep = this.uploadsDir.endsWith(path.sep)
      ? this.uploadsDir
      : `${this.uploadsDir}${path.sep}`;
    if (resolved !== this.uploadsDir && !resolved.startsWith(rootWithSep)) {
      throw new AppError(ErrorCode.PATH_TRAVERSAL, '非法文件路径访问', 403);
    }
    return resolved;
  }
}
