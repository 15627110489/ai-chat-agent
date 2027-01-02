import { z } from 'zod';

export const ErrorCode = {
  // Core & Security
  VALIDATION_FAILED: 'ERR_CORE_VALIDATION_FAILED',
  UNAUTHORIZED: 'ERR_CORE_UNAUTHORIZED',
  NOT_FOUND: 'ERR_CORE_NOT_FOUND',
  INTERNAL_ERROR: 'ERR_CORE_INTERNAL_ERROR',
  PATH_TRAVERSAL: 'ERR_CORE_PATH_TRAVERSAL',

  // Chat & Turn Control
  SESSION_NOT_FOUND: 'ERR_CHAT_SESSION_NOT_FOUND',
  TURN_IN_PROGRESS: 'ERR_CHAT_TURN_IN_PROGRESS',
  EMPTY_INPUT: 'ERR_CHAT_EMPTY_INPUT',
  PROVIDER_NOT_READY: 'ERR_CHAT_PROVIDER_NOT_READY',

  // Codex Engine
  CODEX_UNAVAILABLE: 'ERR_CODEX_UNAVAILABLE',
  CODEX_AUTH_REQUIRED: 'ERR_CODEX_AUTH_REQUIRED',
  CODEX_TURN_FAILED: 'ERR_CODEX_TURN_FAILED',
  CODEX_ABORTED: 'ERR_CODEX_ABORTED',

  // Feature Slice Prefixes
  MEMORY_FAILED: 'ERR_MEMORY_OPERATION_FAILED',
  PLUGIN_FAILED: 'ERR_PLUGIN_OPERATION_FAILED',
  PROJECT_FAILED: 'ERR_PROJECT_OPERATION_FAILED',
  CANVAS_FAILED: 'ERR_CANVAS_OPERATION_FAILED',
} as const;

export type ErrorCodeType = (typeof ErrorCode)[keyof typeof ErrorCode];

export const ApiErrorSchema = z.object({
  code: z.string().min(1),
  message: z.string().min(1),
  turn_id: z.string().optional(),
  details: z.unknown().optional(),
});

export type ApiError = z.infer<typeof ApiErrorSchema>;
