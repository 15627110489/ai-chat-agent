import { describe, expect, it } from 'vitest';
import {
  ChatRequestSchema,
  ErrorCode,
  MessageSchema,
  ProviderCreateSchema,
  SSEEventSchema,
} from './index.js';

describe('core contracts', () => {
  it('validates 5-channel MessagePart union in MessageSchema', () => {
    const parsed = MessageSchema.parse({
      id: 'msg_1',
      session_id: 'sess_1',
      parent_id: null,
      role: 'assistant',
      parts: [
        { type: 'reasoning', text: 'thinking' },
        { type: 'text', text: 'hello' },
        {
          type: 'tool',
          callId: 'call_1',
          name: 'search',
          arguments: { q: 'test' },
          output: 'ok',
          status: 'completed',
        },
        {
          type: 'canvas_patch',
          artifactId: 'art_1',
          title: 'Demo',
          language: 'ts',
          operation: 'create',
          content: 'export const x = 1;',
        },
        {
          type: 'attachment',
          attachmentId: 'att_1',
          filename: 'note.txt',
          mimeType: 'text/plain',
          sizeBytes: 12,
          isImage: false,
          url: '/api/attachments/att_1/file',
        },
      ],
      created_at: new Date().toISOString(),
    });
    expect(parsed.parts).toHaveLength(5);
  });

  it('validates SSE done event and rejects unknown types', () => {
    const valid = SSEEventSchema.safeParse({
      type: 'done',
      turn_id: 'turn_1',
      user_message_id: 'msg_u',
      assistant_message_id: 'msg_a',
      session_title: 'Test',
      codex_thread_id: 'thr_1',
      usage: { prompt_tokens: 1, completion_tokens: 2, total_tokens: 3 },
    });
    expect(valid.success).toBe(true);

    const invalid = SSEEventSchema.safeParse({ type: 'unknown', content: 'x' });
    expect(invalid.success).toBe(false);
  });

  it('applies defaults for ProviderCreateSchema and ChatRequestSchema', () => {
    const provider = ProviderCreateSchema.parse({ name: 'Custom' });
    expect(provider.provider_type).toBe('codex_sdk');
    expect(provider.is_enabled).toBe(true);

    const chat = ChatRequestSchema.parse({ content: 'hi' });
    expect(chat.branch_mode).toBe(false);
    expect(chat.attachment_ids).toEqual([]);
    expect(ErrorCode.TURN_IN_PROGRESS).toBe('ERR_CHAT_TURN_IN_PROGRESS');
  });
});
