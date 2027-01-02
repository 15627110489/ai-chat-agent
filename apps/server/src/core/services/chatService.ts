import crypto from 'node:crypto';
import type {
  ChatRequest,
  MessagePart,
  SSEEvent,
} from '@app/contracts';
import { ErrorCode, SSEEventSchema } from '@app/contracts';
import type { ContextPipeline } from '../context/pipeline.js';
import type { AgentEngine, EngineMcpServerConfig } from '../engine/types.js';
import type { TurnLockManager } from '../engine/turnLock.js';
import type { TurnEventBus } from '../events/turnBus.js';
import type { DevLogger } from '../http/devLogger.js';
import { AppError } from '../http/errors.js';
import type { AttachmentsService } from './attachmentsService.js';
import { buildHistoryForNewThread, getActiveBranchPath } from './messageTree.js';
import { PartAccumulator } from './partAccumulator.js';
import { resolveApiKey, type ProvidersService } from './providersService.js';
import type { SessionsService } from './sessionsService.js';

export interface ChatServiceDeps {
  engine: AgentEngine;
  turnLock: TurnLockManager;
  contextPipeline: ContextPipeline;
  turnBus: TurnEventBus;
  sessions: SessionsService;
  providers: ProvidersService;
  attachments: AttachmentsService;
  logger: DevLogger;
  mode?: 'codex' | 'mock';
  resolveWorkingDirectory?: (projectId: string | null) => string;
  getMcpServers?: () => EngineMcpServerConfig[];
}

export class ChatService {
  private readonly deps: ChatServiceDeps;

  constructor(deps: ChatServiceDeps) {
    this.deps = deps;
  }

  abort(sessionId: string): boolean {
    return this.deps.turnLock.abort(sessionId);
  }

  async streamChat(
    sessionId: string,
    request: ChatRequest,
    signalFromClient: AbortSignal,
    emit: (event: SSEEvent) => void,
    options?: { temporaryChat?: boolean },
  ): Promise<void> {
    const startedAt = Date.now();
    const temporaryChat = Boolean(options?.temporaryChat);
    const session = this.deps.sessions.getRow(sessionId);
    if (!session) {
      throw new AppError(ErrorCode.SESSION_NOT_FOUND, `Session ${sessionId} not found`, 404);
    }

    const content = (request.content ?? '').trim();
    const attachmentRows = this.deps.attachments.getByIds(request.attachment_ids);
    const isRegenerate = !content && attachmentRows.length === 0 && Boolean(request.parent_message_id);
    if (!content && attachmentRows.length === 0 && !isRegenerate) {
      throw new AppError(ErrorCode.EMPTY_INPUT, '消息内容与附件不能同时为空', 400);
    }

    const turnId = `turn_${crypto.randomUUID().replace(/-/g, '').slice(0, 12)}`;
    const controller = this.deps.turnLock.acquire(sessionId, turnId);
    const onClientAbort = () => controller.abort();
    signalFromClient.addEventListener('abort', onClientAbort, { once: true });

    const existingMessages = this.deps.sessions.getMessages(sessionId);
    const isFirstTurn = existingMessages.length === 0;
    const isBranching =
      request.branch_mode ||
      isRegenerate ||
      (request.parent_message_id !== undefined &&
        request.parent_message_id !== session.activeLeafId);

    let assistantParentId: string | null = null;
    let userMessageId: string | null = null;
    let promptText = content;
    let historySourceLeafId: string | null = session.activeLeafId;

    if (isRegenerate && request.parent_message_id) {
      const targetUser = existingMessages.find((msg) => msg.id === request.parent_message_id);
      if (!targetUser) {
        this.deps.turnLock.release(sessionId, turnId);
        signalFromClient.removeEventListener('abort', onClientAbort);
        throw new AppError(ErrorCode.NOT_FOUND, '目标消息不存在，无法重新生成', 404);
      }
      assistantParentId = targetUser.id;
      userMessageId = targetUser.id;
      historySourceLeafId = targetUser.parent_id;
      promptText = targetUser.parts
        .filter((part): part is { type: 'text'; text: string } => part.type === 'text')
        .map((part) => part.text)
        .join('\n');
    } else {
      const parentId =
        request.parent_message_id !== undefined
          ? request.parent_message_id
          : session.activeLeafId;
      historySourceLeafId = parentId;
      const userParts: MessagePart[] = [];
      if (content) {
        userParts.push({ type: 'text', text: content });
      }
      for (const att of attachmentRows) {
        userParts.push({
          type: 'attachment',
          attachmentId: att.id,
          filename: att.filename,
          mimeType: att.mimeType,
          sizeBytes: att.sizeBytes,
          isImage: att.isImage === 1,
          url: `/api/attachments/${att.id}/file`,
        });
      }
      const savedUser = this.deps.sessions.insertMessage({
        sessionId,
        parentId,
        role: 'user',
        parts: userParts,
        providerId: request.provider_id ?? session.providerId,
        model: request.model ?? session.model,
        turnId,
      });
      userMessageId = savedUser.id;
      assistantParentId = savedUser.id;
      this.deps.sessions.setTurnState(sessionId, { activeLeafId: savedUser.id });
    }

    const resetThread = isBranching || !session.codexThreadId;
    const branchMessages = getActiveBranchPath(existingMessages, historySourceLeafId);
    const historyForNewThread = resetThread ? buildHistoryForNewThread(branchMessages) : undefined;
    const imagePaths = attachmentRows
      .filter((att) => att.isImage === 1)
      .map((att) => this.deps.attachments.resolveSafePath(att.storagePath));

    const providerId = request.provider_id ?? session.providerId;
    const rawProvider = providerId
      ? this.deps.providers.getRawById(providerId)
      : this.deps.providers.getDefaultRaw();
    const providerConfig =
      rawProvider && rawProvider.baseUrl.trim()
        ? {
            name: rawProvider.name,
            baseUrl: rawProvider.baseUrl.trim(),
            apiKey: resolveApiKey(rawProvider.apiKey),
          }
        : undefined;

    const developerInstructions = await this.deps.contextPipeline.build({
      sessionId,
      projectId: session.projectId,
      temporaryChat,
      systemPrompt: session.systemPrompt,
      studyMode: request.study_mode,
      canvasMode: request.canvas_mode,
      thinkLonger: request.think_longer,
      activeSkills: request.active_skills,
    });

    const accumulator = new PartAccumulator();
    let emittedError = false;
    let assistantMessageId: string | null = null;
    let finalDoneEvent: SSEEvent | null = null;

    const resolvedModel =
      request.model ?? session.model ?? (this.deps.mode === 'mock' ? 'mock-default' : null);

    const effectiveSandbox =
      request.sandbox_mode ??
      (session.sandboxMode === 'danger_full_access'
        ? 'danger_full_access'
        : session.sandboxMode === 'workspace_write'
          ? 'workspace_write'
          : 'read_only');

    try {
      const turnStream = this.deps.engine.runTurn(
        {
          turnId,
          sessionId,
          codexThreadId: resetThread ? null : session.codexThreadId,
          resetThread,
          prompt: promptText,
          imagePaths,
          developerInstructions,
          historyForNewThread,
          workingDirectory: this.deps.resolveWorkingDirectory?.(session.projectId) ?? process.cwd(),
          model: resolvedModel ?? undefined,
          sandboxMode: effectiveSandbox,
          reasoningEffort:
            request.reasoning_effort ??
            (session.reasoningEffort === 'medium' || session.reasoningEffort === 'high'
              ? session.reasoningEffort
              : 'low'),
          providerConfig,
          mcpServers: this.deps.getMcpServers?.() ?? [],
        },
        controller.signal,
      );

      for await (const rawEvent of turnStream) {
        if (controller.signal.aborted) {
          break;
        }
        const parsed = SSEEventSchema.safeParse(rawEvent);
        if (!parsed.success) {
          continue;
        }
        accumulator.apply(parsed.data);
        if (parsed.data.type === 'error') {
          emittedError = true;
          emit(parsed.data);
          break;
        }
        if (parsed.data.type === 'done') {
          finalDoneEvent = parsed.data;
          continue;
        }
        emit(parsed.data);
      }
    } catch (error: unknown) {
      if (!controller.signal.aborted) {
        emittedError = true;
        const message = error instanceof Error ? error.message : 'Engine execution failed';
        emit({ type: 'error', code: ErrorCode.CODEX_TURN_FAILED, message, turn_id: turnId });
        this.deps.logger.log({
          source: 'server',
          level: 'error',
          module: 'core.chat',
          turnId,
          sessionId,
          code: ErrorCode.CODEX_TURN_FAILED,
          message,
          durationMs: Date.now() - startedAt,
        });
      }
    } finally {
      signalFromClient.removeEventListener('abort', onClientAbort);
      if (accumulator.hasPersistableContent()) {
        const savedAssistant = this.deps.sessions.insertMessage({
          sessionId,
          parentId: assistantParentId,
          role: 'assistant',
          parts: accumulator.parts,
          providerId: rawProvider?.id ?? providerId ?? null,
          model: resolvedModel,
          modelId: resolvedModel ?? 'codex-default',
          usage: accumulator.usage,
          turnId,
        });
        assistantMessageId = savedAssistant.id;
        this.deps.sessions.setTurnState(sessionId, {
          activeLeafId: savedAssistant.id,
          codexThreadId: accumulator.codexThreadId ?? (resetThread ? null : session.codexThreadId),
        });
      }

      if (!emittedError && !controller.signal.aborted) {
        const latestSession = this.deps.sessions.getRow(sessionId);
        const donePayload: SSEEvent = {
          type: 'done',
          turn_id: turnId,
          user_message_id: userMessageId,
          assistant_message_id: assistantMessageId,
          session_title: latestSession?.title ?? session.title,
          codex_thread_id: accumulator.codexThreadId ?? finalDoneEvent?.codex_thread_id ?? null,
          usage: accumulator.usage,
        };
        emit(donePayload);
        if (!temporaryChat) {
          this.deps.turnBus.emitTurnCompleted({
            turnId,
            sessionId,
            userMessageText: promptText,
            assistantMessageId,
            sessionTitle: latestSession?.title ?? session.title,
            isFirstTurn,
          });
        }
      }

      this.deps.logger.log({
        source: 'server',
        level: emittedError ? 'error' : 'info',
        module: 'core.chat',
        turnId,
        sessionId,
        code: emittedError ? ErrorCode.CODEX_TURN_FAILED : undefined,
        message: `${controller.signal.aborted ? 'Turn aborted' : emittedError ? 'Turn failed' : 'Turn completed'} (sandbox=${effectiveSandbox})`,
        durationMs: Date.now() - startedAt,
      });

      this.deps.turnLock.release(sessionId, turnId);
    }
  }
}
