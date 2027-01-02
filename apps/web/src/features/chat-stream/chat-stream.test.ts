import { describe, expect, it } from 'vitest';
import {
  formatReasoningDuration,
  formatReasoningHeader,
  formatTokenUsageLabel,
  getModelChangeLabel,
  resolveScrollLockAfterWheel,
} from './logic';

describe('chat-stream helpers', () => {
  it('formats reasoning durations for tabular-nums display', () => {
    expect(formatReasoningDuration(20)).toBe('0.1秒');
    expect(formatReasoningDuration(4230)).toBe('4.2秒');
    expect(formatReasoningDuration(62_000)).toBe('1分 02秒');
  });

  it('formats reasoning headers for thinking and completed states', () => {
    expect(formatReasoningHeader(true)).toBe('思考中...');
    expect(formatReasoningHeader(true, 1400)).toBe('思考中... 1.4秒');
    expect(formatReasoningHeader(false, 4200)).toBe('用时 4.2秒');
    expect(formatReasoningHeader(false, null)).toBe('思考过程');
  });

  it('formats optional token and duration usage badges', () => {
    expect(formatTokenUsageLabel(undefined)).toBeNull();
    expect(formatTokenUsageLabel({ total_tokens: 0, duration_ms: 0 })).toBeNull();
    expect(formatTokenUsageLabel({ total_tokens: 42 })).toBe('42 tokens');
    expect(formatTokenUsageLabel({ duration_ms: 1200 })).toBe('1.2秒');
    expect(formatTokenUsageLabel({ total_tokens: 42, duration_ms: 1200 })).toBe(
      '42 tokens · 1.2秒',
    );
  });

  it('breaks auto-scroll immediately on upward wheel and re-locks within 48px', () => {
    expect(resolveScrollLockAfterWheel(true, -12, 0)).toBe(false);
    expect(resolveScrollLockAfterWheel(true, 10, 48)).toBe(true);
    expect(resolveScrollLockAfterWheel(false, 10, 24)).toBe(true);
    expect(resolveScrollLockAfterWheel(true, 10, 49)).toBe(false);
  });

  it('renders model change divider label only when consecutive assistant models differ', () => {
    expect(getModelChangeLabel(null, 'gpt-5')).toBeNull();
    expect(getModelChangeLabel('gpt-5', null)).toBeNull();
    expect(getModelChangeLabel('gpt-5', 'gpt-5')).toBeNull();
    expect(getModelChangeLabel('gpt-5', 'gpt-5.4')).toBe('模型已从 gpt-5 更改为 gpt-5.4');
  });
});
