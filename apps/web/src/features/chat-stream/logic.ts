export const STREAM_SCROLL_THRESHOLD_PX = 48;

export function formatReasoningDuration(elapsedMs: number): string {
  const safeMs = Math.max(0, elapsedMs);
  if (safeMs < 60_000) {
    const seconds = Math.max(0.1, safeMs / 1000);
    return `${seconds.toFixed(1)}秒`;
  }
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}分 ${String(seconds).padStart(2, '0')}秒`;
}

export function formatReasoningHeader(
  isThinking: boolean,
  elapsedMs?: number | null,
): string {
  if (isThinking) {
    return elapsedMs !== undefined && elapsedMs !== null && elapsedMs > 0
      ? `思考中... ${formatReasoningDuration(elapsedMs)}`
      : '思考中...';
  }
  if (elapsedMs !== undefined && elapsedMs !== null && elapsedMs > 0) {
    return `用时 ${formatReasoningDuration(elapsedMs)}`;
  }
  return '思考过程';
}

export function formatTokenUsageLabel(usage?: {
  total_tokens?: number;
  duration_ms?: number;
}): string | null {
  if (!usage) {
    return null;
  }
  const segments: string[] = [];
  if (usage.total_tokens && usage.total_tokens > 0) {
    segments.push(`${usage.total_tokens} tokens`);
  }
  if (usage.duration_ms && usage.duration_ms > 0) {
    segments.push(formatReasoningDuration(usage.duration_ms));
  }
  return segments.length > 0 ? segments.join(' · ') : null;
}

export function resolveScrollLockAfterWheel(
  currentLocked: boolean,
  deltaY: number,
  distanceFromBottom: number,
  threshold = STREAM_SCROLL_THRESHOLD_PX,
): boolean {
  if (deltaY < 0) {
    return false;
  }
  if (distanceFromBottom <= threshold) {
    return true;
  }
  return currentLocked && distanceFromBottom <= threshold;
}

export function getModelChangeLabel(
  prevModel: string | null | undefined,
  currModel: string | null | undefined,
): string | null {
  const prev = (prevModel ?? '').trim();
  const curr = (currModel ?? '').trim();
  if (!prev || !curr || prev === curr) {
    return null;
  }
  return `模型已从 ${prev} 更改为 ${curr}`;
}
