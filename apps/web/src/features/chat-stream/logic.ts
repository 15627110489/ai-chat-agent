export const STREAM_SCROLL_THRESHOLD_PX = 48;

export function formatReasoningDuration(elapsedMs: number): string {
  const safeMs = Math.max(0, elapsedMs);
  if (safeMs < 60_000) {
    const seconds = Math.max(0.1, safeMs / 1000);
    return `${seconds.toFixed(1)}s`;
  }
  const totalSeconds = Math.floor(safeMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${minutes}m ${String(seconds).padStart(2, '0')}s`;
}

export function formatReasoningHeader(
  isThinking: boolean,
  elapsedMs?: number | null,
): string {
  if (isThinking) {
    return elapsedMs !== undefined && elapsedMs !== null && elapsedMs > 0
      ? `Thinking... ${formatReasoningDuration(elapsedMs)}`
      : 'Thinking...';
  }
  if (elapsedMs !== undefined && elapsedMs !== null && elapsedMs > 0) {
    return `Thought for ${formatReasoningDuration(elapsedMs)}`;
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
