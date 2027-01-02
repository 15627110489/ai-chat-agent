import { ChatRequestSchema, ErrorCode, SSEEventSchema } from '@app/contracts';
import type { FastifyInstance } from 'fastify';
import { AppError } from '../http/errors.js';
import type { ChatService } from '../services/chatService.js';
import type { SessionsService } from '../services/sessionsService.js';
import type { TurnLockManager } from '../engine/turnLock.js';

export function registerChatRoutes(
  app: FastifyInstance,
  chatService: ChatService,
  sessions: SessionsService,
  turnLock: TurnLockManager,
): void {
  app.post<{ Params: { id: string } }>('/api/sessions/:id/chat', async (request, reply) => {
    const sessionId = request.params.id;
    const body = ChatRequestSchema.parse(request.body ?? {});

    // Pre-check session and lock before hijacking response for SSE.
    if (!sessions.getRow(sessionId)) {
      throw new AppError(ErrorCode.SESSION_NOT_FOUND, `Session ${sessionId} not found`, 404);
    }
    if (turnLock.isActive(sessionId)) {
      throw new AppError(
        ErrorCode.TURN_IN_PROGRESS,
        '当前会话已有进行中的回复，请先停止或等待完成',
        409,
      );
    }

    const content = (body.content ?? '').trim();
    const isRegenerate = !content && body.attachment_ids.length === 0 && Boolean(body.parent_message_id);
    if (!content && body.attachment_ids.length === 0 && !isRegenerate) {
      throw new AppError(ErrorCode.EMPTY_INPUT, '消息内容与附件不能同时为空', 400);
    }

    reply.hijack();
    reply.raw.writeHead(200, {
      'Content-Type': 'text/event-stream; charset=utf-8',
      'Cache-Control': 'no-cache, no-transform',
      Connection: 'keep-alive',
      'X-Accel-Buffering': 'no',
    });

    const clientAbort = new AbortController();
    const onClose = () => {
      if (!reply.raw.writableEnded) {
        clientAbort.abort();
      }
    };
    reply.raw.on('close', onClose);

    const temporaryChat = request.headers['x-temporary-chat'] === '1';

    try {
      await chatService.streamChat(
        sessionId,
        body,
        clientAbort.signal,
        (event) => {
          if (reply.raw.writableEnded || reply.raw.destroyed) {
            return;
          }
          const validated = SSEEventSchema.safeParse(event);
          if (validated.success) {
            reply.raw.write(`data: ${JSON.stringify(validated.data)}\n\n`);
          }
        },
        { temporaryChat },
      );
    } finally {
      reply.raw.off('close', onClose);
      if (!reply.raw.writableEnded && !reply.raw.destroyed) {
        reply.raw.end();
      }
    }
  });

  app.post<{ Params: { id: string } }>('/api/sessions/:id/abort', async (request, reply) => {
    const aborted = chatService.abort(request.params.id);
    return reply.send({ ok: true, aborted });
  });
}
