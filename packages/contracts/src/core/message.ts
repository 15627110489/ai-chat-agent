import { z } from 'zod';

export const MessageRoleSchema = z.enum(['user', 'assistant', 'system']);
export type MessageRole = z.infer<typeof MessageRoleSchema>;

export const TextPartSchema = z.object({
  type: z.literal('text'),
  text: z.string(),
});

export const ReasoningPartSchema = z.object({
  type: z.literal('reasoning'),
  text: z.string(),
});

export const ToolPartSchema = z.object({
  type: z.literal('tool'),
  callId: z.string(),
  name: z.string(),
  arguments: z.record(z.unknown()),
  output: z.string().optional(),
  status: z.enum(['running', 'completed', 'error']),
});

export const CanvasPatchPartSchema = z.object({
  type: z.literal('canvas_patch'),
  artifactId: z.string(),
  title: z.string(),
  language: z.string(),
  operation: z.enum(['create', 'replace', 'patch']),
  content: z.string(),
});

export const AttachmentPartSchema = z.object({
  type: z.literal('attachment'),
  attachmentId: z.string(),
  filename: z.string(),
  mimeType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  isImage: z.boolean(),
  url: z.string(),
});

export const MessagePartSchema = z.discriminatedUnion('type', [
  TextPartSchema,
  ReasoningPartSchema,
  ToolPartSchema,
  CanvasPatchPartSchema,
  AttachmentPartSchema,
]);

export type MessagePart = z.infer<typeof MessagePartSchema>;

export const UsageSchema = z.object({
  prompt_tokens: z.number().int().nonnegative().default(0),
  completion_tokens: z.number().int().nonnegative().default(0),
  total_tokens: z.number().int().nonnegative().default(0),
  cached_input_tokens: z.number().int().nonnegative().optional(),
  duration_ms: z.number().int().nonnegative().optional(),
});

export type MessageUsage = z.infer<typeof UsageSchema>;

export const MessageSchema = z.object({
  id: z.string(),
  session_id: z.string(),
  parent_id: z.string().nullable(),
  role: MessageRoleSchema,
  parts: z.array(MessagePartSchema),
  provider_id: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  model_id: z.string().nullable().optional(),
  usage: UsageSchema.optional(),
  turn_id: z.string().nullable().optional(),
  created_at: z.string(),
});

export type Message = z.infer<typeof MessageSchema>;
