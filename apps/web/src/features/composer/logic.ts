import type { ReasoningEffort, ReasoningTier } from '@app/contracts';

export interface ReasoningTierMeta {
  tier: ReasoningTier;
  label: string;
  description: string;
  effort: ReasoningEffort;
}

export const REASONING_TIER_META: ReadonlyArray<ReasoningTierMeta> = [
  { tier: 'instant', label: 'Instant', description: '极速响应', effort: 'low' },
  { tier: 'medium', label: 'Medium', description: '均衡推理', effort: 'medium' },
  { tier: 'high', label: 'High', description: '深度分析', effort: 'high' },
  { tier: 'extra_high', label: 'Extra High', description: '增强推导', effort: 'high' },
  { tier: 'pro', label: 'Pro', description: '极致思辨', effort: 'high' },
];

export function getTierIndex(tier: ReasoningTier): number {
  const idx = REASONING_TIER_META.findIndex((item) => item.tier === tier);
  return idx >= 0 ? idx : 0;
}

export function getTierMeta(tier: ReasoningTier): ReasoningTierMeta {
  return REASONING_TIER_META[getTierIndex(tier)] ?? REASONING_TIER_META[0]!;
}

export function tierToReasoningEffort(tier: ReasoningTier): ReasoningEffort {
  return getTierMeta(tier).effort;
}

export function effortToDefaultTier(effort: ReasoningEffort): ReasoningTier {
  if (effort === 'high') {
    return 'high';
  }
  if (effort === 'medium') {
    return 'medium';
  }
  return 'instant';
}

export function stepReasoningTier(current: ReasoningTier, delta: -1 | 1): ReasoningTier {
  const idx = getTierIndex(current);
  const clamped = Math.max(0, Math.min(REASONING_TIER_META.length - 1, idx + delta));
  return REASONING_TIER_META[clamped]?.tier ?? 'instant';
}

export function shouldSubmitOnKeyDown(event: {
  key: string;
  shiftKey: boolean;
  isComposing?: boolean;
  keyCode?: number;
}): boolean {
  if (event.key !== 'Enter') {
    return false;
  }
  if (event.shiftKey || event.isComposing || event.keyCode === 229) {
    return false;
  }
  return true;
}
