import crypto from 'node:crypto';
import cors from '@fastify/cors';
import multipart from '@fastify/multipart';
import Fastify, { type FastifyInstance } from 'fastify';
import { ContextPipeline } from '../context/pipeline.js';
import type { AppDb } from '../db/client.js';
import { TurnLockManager } from '../engine/turnLock.js';
import type { AgentEngine } from '../engine/types.js';
import { deriveSessionTitle, TurnEventBus } from '../events/turnBus.js';
import { registerAttachmentsRoutes } from '../routes/attachmentsRoutes.js';
import { registerChatRoutes } from '../routes/chatRoutes.js';
import { registerCodexRoutes } from '../routes/codexRoutes.js';
import { registerProvidersRoutes } from '../routes/providersRoutes.js';
import { registerSessionsRoutes } from '../routes/sessionsRoutes.js';
import { registerSettingsRoutes } from '../routes/settingsRoutes.js';
import { AttachmentsService } from '../services/attachmentsService.js';
import { ChatService } from '../services/chatService.js';
import { ProvidersService } from '../services/providersService.js';
import { SessionsService } from '../services/sessionsService.js';
import { SettingsService } from '../services/settingsService.js';
import { registerMcpFeature } from '../../features/mcp/index.js';
import { registerMemoryFeature } from '../../features/memory/index.js';
import { registerProjectsFeature } from '../../features/projects/index.js';
import { registerShareFeature } from '../../features/share/index.js';
import { registerTerminalFeature } from '../../features/terminal/index.js';
import { ErrorCode } from '@app/contracts';
import { DevLogger, registerDevLogRoute } from './devLogger.js';
import { AppError, handleFastifyError } from './errors.js';

export interface BuildServerOptions {
  db: AppDb;
  engine: AgentEngine;
  mode: 'codex' | 'mock';
  uploadsDir: string;
  logFilePath: string | null;
  isDev: boolean;
  desktopAuthToken?: string;
}

function isTokenEqual(expected: string, actual: string): boolean {
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export async function buildServer(options: BuildServerOptions): Promise<FastifyInstance> {
  const app = Fastify({ logger: false });
  const logger = new DevLogger(options.logFilePath);
  const turnLock = new TurnLockManager();
  const contextPipeline = new ContextPipeline();
  const turnBus = new TurnEventBus(logger);

  const providersService = new ProvidersService(options.db);
  const settingsService = new SettingsService(options.db);
  const attachmentsService = new AttachmentsService(options.db, options.uploadsDir);
  const sessionsService = new SessionsService(options.db);

  // Priority 10: static base instructions
  contextPipeline.register({
    id: 'core.base',
    priority: 10,
    contribute: () => '你是一个严谨、务实、乐于协作的本地 AI 工程助手。请使用清晰简洁的中文回复。',
  });

  // Priority 20: static personalization from settings
  contextPipeline.register({
    id: 'core.personalization',
    priority: 20,
    contribute: (input) => {
      const prefs = settingsService.getPersonalization();
      const lines: string[] = [];
      if (prefs.nickname) {
        lines.push(`用户昵称：${prefs.nickname}`);
      }
      lines.push(`回答风格偏好：${prefs.tone}`);
      if (prefs.custom_instructions.trim()) {
        lines.push(prefs.custom_instructions.trim());
      }
      if (input.systemPrompt.trim()) {
        lines.push(input.systemPrompt.trim());
      }
      return lines.join('\n');
    },
  });

  // Priority 85: dynamic per-turn toggles
  contextPipeline.register({
    id: 'core.turnModes',
    priority: 85,
    contribute: (input) => {
      const flags: string[] = [];
      if (input.studyMode) {
        flags.push('当前为学习引导模式：请分步讲解并给出关键思考提示。');
      }
      if (input.canvasMode) {
        flags.push('当前为 Canvas 模式：适合大段文档/代码时请输出结构化结果。');
      }
      if (input.thinkLonger) {
        flags.push('请进行更充分的权衡与边界检查后再给出结论。');
      }
      return flags.length > 0 ? flags.join('\n') : null;
    },
  });

  // Non-blocking first-turn auto-title listener
  turnBus.onTurnCompleted((event) => {
    if (event.isFirstTurn && event.sessionTitle === '新对话') {
      const title = deriveSessionTitle(event.userMessageText);
      sessionsService.setTurnState(event.sessionId, { title });
    }
  });

  const projectsService = registerProjectsFeature(app, options.db, contextPipeline);
  registerMemoryFeature(app, options.db, contextPipeline);
  const mcpService = registerMcpFeature(app, options.db);
  registerTerminalFeature(app, (projectId) => projectsService.getRow(projectId)?.workspacePath ?? '');
  registerShareFeature(app, options.db, sessionsService);

  const chatService = new ChatService({
    engine: options.engine,
    turnLock,
    contextPipeline,
    turnBus,
    sessions: sessionsService,
    providers: providersService,
    attachments: attachmentsService,
    logger,
    mode: options.mode,
    resolveWorkingDirectory: (projectId) => projectsService.resolveWorkingDirectory(projectId),
    getMcpServers: () => mcpService.getEnabledEngineConfigs(),
  });

  app.setErrorHandler(handleFastifyError);
  await app.register(cors, { origin: true });
  await app.register(multipart, { limits: { fileSize: 25 * 1024 * 1024 } });

  const desktopToken = options.desktopAuthToken?.trim();
  if (desktopToken && options.mode !== 'mock') {
    app.addHook('onRequest', async (request) => {
      if (request.method === 'OPTIONS') {
        return;
      }
      const pathname = request.url.split('?')[0] ?? '';
      if (!pathname.startsWith('/api/') || (request.method === 'GET' && pathname === '/api/health')) {
        return;
      }
      const header = request.headers['x-desktop-token'];
      const presented = typeof header === 'string' ? header : '';
      if (!presented || !isTokenEqual(desktopToken, presented)) {
        throw new AppError(ErrorCode.UNAUTHORIZED, 'Invalid or missing X-Desktop-Token', 401);
      }
    });
  }

  app.get('/api/health', async (_request, reply) => {
    return reply.send({ ok: true, mode: options.mode });
  });

  registerCodexRoutes(app, options.engine);
  registerProvidersRoutes(app, providersService, options.mode);
  registerSettingsRoutes(app, settingsService);
  registerAttachmentsRoutes(app, attachmentsService);
  registerSessionsRoutes(app, sessionsService, settingsService);
  registerChatRoutes(app, chatService, sessionsService, turnLock);

  if (options.isDev) {
    registerDevLogRoute(app, logger);
  }

  return app;
}
