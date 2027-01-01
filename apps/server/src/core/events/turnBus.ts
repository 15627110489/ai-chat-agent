import type { DevLogger } from '../http/devLogger.js';

export interface TurnCompletedEvent {
  turnId: string;
  sessionId: string;
  userMessageText: string;
  assistantMessageId: string | null;
  sessionTitle: string;
  isFirstTurn: boolean;
}

export type TurnCompletedListener = (event: TurnCompletedEvent) => Promise<void> | void;

export class TurnEventBus {
  private readonly listeners: TurnCompletedListener[] = [];
  private readonly logger: DevLogger;

  constructor(logger: DevLogger) {
    this.logger = logger;
  }

  onTurnCompleted(listener: TurnCompletedListener): void {
    this.listeners.push(listener);
  }

  emitTurnCompleted(event: TurnCompletedEvent): void {
    for (const listener of this.listeners) {
      Promise.resolve()
        .then(() => listener(event))
        .catch((error: unknown) => {
          this.logger.log({
            source: 'server',
            level: 'warn',
            module: 'core.events',
            turnId: event.turnId,
            sessionId: event.sessionId,
            code: 'ERR_CORE_INTERNAL_ERROR',
            message: error instanceof Error ? error.message : 'Post-turn listener failed',
          });
        });
    }
  }
}

export function deriveSessionTitle(prompt: string): string {
  const normalized = prompt.replace(/\s+/g, ' ').trim();
  if (!normalized) {
    return '新对话';
  }
  const clean = normalized.replace(/^\/mock-(reasoning|tools|canvas|error)\s*/i, '').trim();
  const source = clean || normalized;
  return source.length > 28 ? `${source.slice(0, 28)}…` : source;
}
