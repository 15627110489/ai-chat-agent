import { z } from 'zod';
import { UsageSchema } from './message.js';

export const SSEEventSchema = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('status'),
    stage: z.string(),
    message: z.string(),
  }),
  z.object({
    type: z.literal('reasoning'),
    content: z.string(),
  }),
  z.object({
    type: z.literal('delta'),
    content: z.string(),
  }),
  z.object({
    type: z.literal('tool_call'),
    call_id: z.string(),
    name: z.string(),
    arguments: z.record(z.unknown()),
  }),
  z.object({
    type: z.literal('tool_result'),
    call_id: z.string(),
    name: z.string(),
    output: z.string(),
    is_error: z.boolean().optional(),
  }),
  z.object({
    type: z.literal('canvas_patch'),
    artifact_id: z.string(),
    title: z.string(),
    language: z.string(),
    operation: z.enum(['create', 'replace', 'patch']),
    content: z.string(),
  }),
  z.object({
    type: z.literal('done'),
    turn_id: z.string(),
    user_message_id: z.string().nullable(),
    assistant_message_id: z.string().nullable(),
    session_title: z.string(),
    codex_thread_id: z.string().nullable(),
    usage: UsageSchema,
  }),
  z.object({
    type: z.literal('error'),
    code: z.string(),
    message: z.string(),
    turn_id: z.string().optional(),
  }),
]);

export type SSEEvent = z.infer<typeof SSEEventSchema>;
