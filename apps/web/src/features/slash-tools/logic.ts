import type { SlashToolItem } from '@app/contracts';

export const SCROLL_LOCK_THRESHOLD_PX = 48;

export const DEFAULT_SLASH_TOOLS: ReadonlyArray<SlashToolItem> = [
  { id: 'search', command: '/Search', label: 'Search', description: '联网检索实时资料与网页来源' },
  {
    id: 'deep_research',
    command: '/DeepResearch',
    label: 'DeepResearch',
    description: '多步深度调研并汇总结构化报告',
  },
  { id: 'image', command: '/Image', label: 'Image', description: '生成或编辑配图与视觉草图' },
  { id: 'plan', command: '/Plan', label: 'Plan', description: '先输出分步执行方案再动手实现' },
];

export function extractSlashQuery(text: string): string | null {
  if (!text.startsWith('/')) {
    return null;
  }
  if (/\s/.test(text)) {
    return null;
  }
  return text.slice(1);
}

export function filterSlashTools(
  tools: ReadonlyArray<SlashToolItem>,
  query: string,
): SlashToolItem[] {
  const normalized = query.trim().toLowerCase();
  if (!normalized) {
    return [...tools];
  }
  return tools.filter(
    (tool) =>
      tool.command.toLowerCase().includes(normalized) ||
      tool.label.toLowerCase().includes(normalized) ||
      tool.description.toLowerCase().includes(normalized),
  );
}

export function cycleSlashIndex(current: number, length: number, delta: -1 | 1): number {
  if (length <= 0) {
    return 0;
  }
  return (current + delta + length) % length;
}

export interface ScrollMetrics {
  scrollHeight: number;
  scrollTop: number;
  clientHeight: number;
}

export function computeDistanceFromBottom(metrics: ScrollMetrics): number {
  return Math.max(0, metrics.scrollHeight - metrics.scrollTop - metrics.clientHeight);
}

export function isNearBottom(
  metrics: ScrollMetrics,
  threshold = SCROLL_LOCK_THRESHOLD_PX,
): boolean {
  return computeDistanceFromBottom(metrics) <= threshold;
}

export function nextAutoScrollState(
  metrics: ScrollMetrics,
  threshold = SCROLL_LOCK_THRESHOLD_PX,
): boolean {
  return isNearBottom(metrics, threshold);
}
