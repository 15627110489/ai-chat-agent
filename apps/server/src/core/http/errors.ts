import { ApiErrorSchema, ErrorCode } from '@app/contracts';
import type { FastifyError, FastifyReply, FastifyRequest } from 'fastify';
import { ZodError } from 'zod';

export class AppError extends Error {
  public readonly code: string;
  public readonly statusCode: number;
  public readonly turnId?: string;
  public readonly details?: unknown;

  constructor(
    code: string,
    message: string,
    statusCode = 400,
    options?: { turnId?: string; details?: unknown },
  ) {
    super(message);
    this.name = 'AppError';
    this.code = code;
    this.statusCode = statusCode;
    this.turnId = options?.turnId;
    this.details = options?.details;
  }
}

export function handleFastifyError(
  error: FastifyError | Error,
  _request: FastifyRequest,
  reply: FastifyReply,
): void {
  if (error instanceof AppError) {
    const payload = ApiErrorSchema.parse({
      code: error.code,
      message: error.message,
      turn_id: error.turnId,
      details: error.details,
    });
    void reply.status(error.statusCode).send(payload);
    return;
  }

  if (error instanceof ZodError) {
    const payload = ApiErrorSchema.parse({
      code: ErrorCode.VALIDATION_FAILED,
      message: '请求参数校验失败',
      details: error.flatten(),
    });
    void reply.status(400).send(payload);
    return;
  }

  const statusCode =
    'statusCode' in error && typeof error.statusCode === 'number' ? error.statusCode : 500;
  const payload = ApiErrorSchema.parse({
    code: statusCode >= 500 ? ErrorCode.INTERNAL_ERROR : ErrorCode.VALIDATION_FAILED,
    message: error.message || 'Internal Server Error',
  });
  void reply.status(statusCode).send(payload);
}
