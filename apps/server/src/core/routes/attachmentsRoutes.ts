import fs from 'node:fs';
import { ErrorCode } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import { AppError } from '../http/errors.js';
import type { AttachmentsService } from '../services/attachmentsService.js';

export function registerAttachmentsRoutes(app: FastifyInstance, service: AttachmentsService): void {
  app.post('/api/attachments', async (request, reply) => {
    const part = await request.file();
    if (!part) {
      throw new AppError(ErrorCode.VALIDATION_FAILED, '缺少上传文件', 400);
    }
    const buffer = await part.toBuffer();
    const sessionField = part.fields['session_id'];
    const sessionId =
      sessionField && !Array.isArray(sessionField) && sessionField.type === 'field'
        ? String(sessionField.value)
        : null;

    const saved = service.save({
      filename: part.filename,
      mimeType: part.mimetype,
      buffer,
      sessionId,
    });
    return reply.status(201).send(saved);
  });

  app.get<{ Params: { id: string } }>('/api/attachments/:id/file', async (request, reply) => {
    const id = request.params.id;
    if (id.includes('..') || id.includes('/') || id.includes('\\')) {
      throw new AppError(ErrorCode.PATH_TRAVERSAL, '非法文件路径访问', 403);
    }
    const row = service.getRow(id);
    if (!row) {
      throw new AppError(ErrorCode.NOT_FOUND, `Attachment ${id} not found`, 404);
    }
    const filePath = service.resolveSafePath(row.storagePath);
    if (!fs.existsSync(filePath)) {
      throw new AppError(ErrorCode.NOT_FOUND, '附件文件不存在', 404);
    }
    const stream = fs.createReadStream(filePath);
    return reply
      .header('Content-Type', row.mimeType)
      .header('Content-Disposition', `inline; filename="${encodeURIComponent(row.filename)}"`)
      .send(stream);
  });
}
