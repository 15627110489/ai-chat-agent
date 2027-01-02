import { describe, expect, it } from 'vitest';
import {
  formatReasoningDuration,
  formatReasoningHeader,
  formatTokenUsageLabel,
  resolveScrollLockAfterWheel,
} from './logic';

describe('chat-stream helpers', () => {
  it('formats reasoning durations for tabular-nums display', () => {
    expect(formatReasoningDuration(20)).toBe('0.1s');
    expect(formatReasoningDuration(4230)).toBe('4.2s');
    expect(formatReasoningDuration(62_000)).toBe('1m 02s');
  });

  it('formats reasoning headers for thinking and completed states', () => {
    expect(formatReasoningHeader(true)).toBe('Thinking...');
    expect(formatReasoningHeader(true, 1400)).toBe('Thinking... 1.4s');
    expect(formatReasoningHeader(false, 4200)).toBe('Thought for 4.2s');
    expect(formatReasoningHeader(false, null)).toBe('思考过程');
  });

  it('formats optional token and duration usage badges', () => {
    expect(formatTokenUsageLabel(undefined)).toBeNull();
    expect(formatTokenUsageLabel({ total_tokens: 0, duration_ms: 0 })).toBeNull();
    expect(formatTokenUsageLabel({ total_tokens: 42 })).toBe('42 tokens');
    expect(formatTokenUsageLabel({ duration_ms: 1200 })).toBe('1.2s');
    expect(formatTokenUsageLabel({ total_tokens: 42, duration_ms: 1200 })).toBe(
      '42 tokens · 1.2s',
    );
  });

  it('breaks auto-scroll immediately on upward wheel and re-locks within 48px', () => {
    expect(resolveScrollLockAfterWheel(true, -12, 0)).toBe(false);
    expect(resolveScrollLockAfterWheel(true, 10, 48)).toBe(true);
    expect(resolveScrollLockAfterWheel(false, 10, 24)).toBe(true);
    expect(resolveScrollLockAfterWheel(true, 10, 49)).toBe(false);
  });
});
