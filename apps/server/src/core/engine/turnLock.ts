import { ErrorCode } from '@app/contracts';
import { AppError } from '../http/errors.js';

interface ActiveTurn {
  turnId: string;
  controller: AbortController;
}

export class TurnLockManager {
  private readonly active = new Map<string, ActiveTurn>();

  acquire(sessionId: string, turnId: string): AbortController {
    const existing = this.active.get(sessionId);
    if (existing) {
      throw new AppError(
        ErrorCode.TURN_IN_PROGRESS,
        '当前会话已有进行中的回复，请先停止或等待完成',
        409,
        { turnId: existing.turnId },
      );
    }
    const controller = new AbortController();
    this.active.set(sessionId, { turnId, controller });
    return controller;
  }

  abort(sessionId: string): boolean {
    const existing = this.active.get(sessionId);
    if (!existing) {
      return false;
    }
    existing.controller.abort();
    return true;
  }

  release(sessionId: string, turnId: string): void {
    const existing = this.active.get(sessionId);
    if (existing && existing.turnId === turnId) {
      this.active.delete(sessionId);
    }
  }

  isActive(sessionId: string): boolean {
    return this.active.has(sessionId);
  }
}
