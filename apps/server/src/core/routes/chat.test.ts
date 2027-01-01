import { ErrorCode, type SSEEvent, type SessionDetail } from '@app/contracts';
import { describe, expect, it } from 'vitest';
import { ContextPipeline } from '../context/pipeline.js';
import { createDb } from '../db/client.js';
import { MockAgentEngine } from '../engine/mockEngine.js';
import { TurnLockManager } from '../engine/turnLock.js';
import { TurnEventBus } from '../events/turnBus.js';
import { DevLogger } from '../http/devLogger.js';
import { buildServer } from '../http/server.js';
import { AttachmentsService } from '../services/attachmentsService.js';
import { ChatService } from '../services/chatService.js';
import { ProvidersService } from '../services/providersService.js';
import { SessionsService } from '../services/sessionsService.js';

function createHarness(chunkDelayMs = 0) {
  const dbCtx = createDb(':memory:');
  const logger = new DevLogger(null);
  const turnLock = new TurnLockManager();
  const contextPipeline = new ContextPipeline();
  const turnBus = new TurnEventBus(logger);
  const sessions = new SessionsService(dbCtx.db);
  const providers = new ProvidersService(dbCtx.db);
  const attachments = new AttachmentsService(dbCtx.db, ':memory:');
  const engine = new MockAgentEngine(chunkDelayMs);
  const chat = new ChatService({
    engine,
    turnLock,
    contextPipeline,
    turnBus,
    sessions,
    providers,
    attachments,
    logger,
  });
  return { dbCtx, sessions, chat, turnLock };
}

describe('chat streaming, turn lock, abort & branching', () => {
  it('streams /mock-reasoning, /mock-tools, /mock-canvas, and /mock-error', async () => {
    const { dbCtx, sessions, chat } = createHarness(0);
    try {
      const session = sessions.create({
        title: '新对话',
        system_prompt: '',
        sandbox_mode: 'read_only',
        reasoning_effort: 'low',
      });

      const reasoningEvents: SSEEvent[] = [];
      await chat.streamChat(
        session.id,
        {
          content: '/mock-reasoning',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        (event) => reasoningEvents.push(event),
      );
      expect(reasoningEvents.some((e) => e.type === 'reasoning')).toBe(true);
      expect(reasoningEvents.some((e) => e.type === 'delta')).toBe(true);
      expect(reasoningEvents.at(-1)?.type).toBe('done');

      const toolEvents: SSEEvent[] = [];
      await chat.streamChat(
        session.id,
        {
          content: '/mock-tools',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        (event) => toolEvents.push(event),
      );
      expect(toolEvents.filter((e) => e.type === 'tool_call')).toHaveLength(2);
      expect(toolEvents.filter((e) => e.type === 'tool_result')).toHaveLength(2);

      const canvasEvents: SSEEvent[] = [];
      await chat.streamChat(
        session.id,
        {
          content: '/mock-canvas',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        (event) => canvasEvents.push(event),
      );
      expect(canvasEvents.some((e) => e.type === 'canvas_patch')).toBe(true);

      const errorEvents: SSEEvent[] = [];
      await chat.streamChat(
        session.id,
        {
          content: '/mock-error',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        (event) => errorEvents.push(event),
      );
      expect(errorEvents.some((e) => e.type === 'error' && e.code === ErrorCode.CODEX_TURN_FAILED)).toBe(true);
    } finally {
      dbCtx.close();
    }
  });

  it('rejects concurrent turn with 409 and persists partial output on abort', async () => {
    const { dbCtx, sessions, chat } = createHarness(25);
    try {
      const session = sessions.create({
        title: '新对话',
        system_prompt: '',
        sandbox_mode: 'read_only',
        reasoning_effort: 'low',
      });

      const firstPromise = chat.streamChat(
        session.id,
        {
          content: '请输出一段足够长的回复以便测试中途停止和并发锁',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        () => {},
      );

      await new Promise((resolve) => setTimeout(resolve, 40));

      await expect(
        chat.streamChat(
          session.id,
          {
            content: '并发请求',
            branch_mode: false,
            attachment_ids: [],
            active_skills: [],
            study_mode: false,
            canvas_mode: false,
            think_longer: false,
          },
          new AbortController().signal,
          () => {},
        ),
      ).rejects.toMatchObject({ statusCode: 409, code: ErrorCode.TURN_IN_PROGRESS });

      expect(chat.abort(session.id)).toBe(true);
      await firstPromise;

      const detail: SessionDetail = sessions.getDetail(session.id);
      const assistantMsgs = detail.messages.filter((m) => m.role === 'assistant');
      expect(assistantMsgs).toHaveLength(1);
      expect(assistantMsgs[0]?.parts.length).toBeGreaterThan(0);
    } finally {
      dbCtx.close();
    }
  });

  it('creates sibling branches on edit-resend and resets codex thread id on branch switch', async () => {
    const { dbCtx, sessions, chat } = createHarness(0);
    try {
      const session = sessions.create({
        title: '新对话',
        system_prompt: '',
        sandbox_mode: 'read_only',
        reasoning_effort: 'low',
      });

      await chat.streamChat(
        session.id,
        {
          content: '第一版问题',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        () => {},
      );

      await chat.streamChat(
        session.id,
        {
          content: '第二版问题',
          parent_message_id: null,
          branch_mode: true,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        () => {},
      );

      const detail = sessions.getDetail(session.id);
      const rootUsers = detail.messages.filter((m) => m.role === 'user' && m.parent_id === null);
      expect(rootUsers).toHaveLength(2);
      expect(detail.codex_thread_id).toBeTruthy();

      const switched = sessions.update(session.id, { active_leaf_id: rootUsers[0]?.id ?? null });
      expect(switched.codex_thread_id).toBeNull();
    } finally {
      dbCtx.close();
    }
  });

  it('creates sibling assistant messages on regenerate and updates active_leaf_id', async () => {
    const { dbCtx, sessions, chat } = createHarness(0);
    try {
      const session = sessions.create({
        title: '新对话',
        system_prompt: '',
        sandbox_mode: 'read_only',
        reasoning_effort: 'low',
      });

      await chat.streamChat(
        session.id,
        {
          content: '请介绍一下微内核',
          branch_mode: false,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        () => {},
      );

      const firstDetail = sessions.getDetail(session.id);
      const userMsg = firstDetail.messages.find((m) => m.role === 'user');
      expect(userMsg).toBeDefined();

      await chat.streamChat(
        session.id,
        {
          content: null,
          parent_message_id: userMsg?.id,
          branch_mode: true,
          attachment_ids: [],
          active_skills: [],
          study_mode: false,
          canvas_mode: false,
          think_longer: false,
        },
        new AbortController().signal,
        () => {},
      );

      const secondDetail = sessions.getDetail(session.id);
      const siblings = secondDetail.messages.filter(
        (m) => m.role === 'assistant' && m.parent_id === userMsg?.id,
      );
      expect(siblings).toHaveLength(2);
      expect(secondDetail.active_leaf_id).toBe(siblings[1]?.id);
    } finally {
      dbCtx.close();
    }
  });

  it('validates empty input/unknown session, streams SSE, and auto-titles first turn', async () => {
    const dbCtx = createDb(':memory:');
    const app = await buildServer({
      db: dbCtx.db,
      engine: new MockAgentEngine(0),
      mode: 'mock',
      uploadsDir: ':memory:',
      logFilePath: null,
      isDev: false,
    });

    try {
      const missingRes = await app.inject({
        method: 'POST',
        url: '/api/sessions/sess_missing/chat',
        payload: { content: 'hi' },
      });
      expect(missingRes.statusCode).toBe(404);
      expect((missingRes.json() as { code: string }).code).toBe(ErrorCode.SESSION_NOT_FOUND);

      const createRes = await app.inject({ method: 'POST', url: '/api/sessions', payload: {} });
      expect(createRes.statusCode).toBe(201);
      const session = createRes.json() as { id: string; title: string };
      expect(session.title).toBe('新对话');

      const emptyRes = await app.inject({
        method: 'POST',
        url: `/api/sessions/${session.id}/chat`,
        payload: { content: '   ' },
      });
      expect(emptyRes.statusCode).toBe(400);
      expect((emptyRes.json() as { code: string }).code).toBe(ErrorCode.EMPTY_INPUT);

      const streamRes = await app.inject({
        method: 'POST',
        url: `/api/sessions/${session.id}/chat`,
        payload: { content: '/mock-reasoning 你好世界' },
      });
      expect(streamRes.statusCode).toBe(200);
      expect(streamRes.headers['content-type']).toContain('text/event-stream');
      expect(streamRes.body).toContain('"type":"reasoning"');
      expect(streamRes.body).toContain('"type":"delta"');
      expect(streamRes.body).toContain('"type":"done"');

      await new Promise((resolve) => setTimeout(resolve, 30));
      const detailRes = await app.inject({ method: 'GET', url: `/api/sessions/${session.id}` });
      const detail = detailRes.json() as SessionDetail;
      expect(detail.title).toBe('你好世界');
    } finally {
      await app.close();
      dbCtx.close();
    }
  });
});
