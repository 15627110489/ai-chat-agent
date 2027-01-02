import type { KeyboardEvent } from 'react';
import { getTierIndex, getTierMeta, REASONING_TIER_META } from '../logic';
import { useComposerStore } from '../store';

export function ReasoningSlider() {
  const reasoningTier = useComposerStore((s) => s.reasoningTier);
  const setReasoningTier = useComposerStore((s) => s.setReasoningTier);
  const stepTier = useComposerStore((s) => s.stepTier);

  const index = getTierIndex(reasoningTier);
  const meta = getTierMeta(reasoningTier);
  const fillPercent = `${(index / (REASONING_TIER_META.length - 1)) * 100}%`;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft' || event.key === 'ArrowDown') {
      event.preventDefault();
      stepTier(-1);
    } else if (event.key === 'ArrowRight' || event.key === 'ArrowUp') {
      event.preventDefault();
      stepTier(1);
    } else if (event.key === 'Home') {
      event.preventDefault();
      setReasoningTier('instant');
    } else if (event.key === 'End') {
      event.preventDefault();
      setReasoningTier('pro');
    }
  };

  return (
    <div
      role="slider"
      tabIndex={0}
      data-testid="reasoning-slider"
      aria-label="推理强度"
      aria-valuemin={0}
      aria-valuemax={REASONING_TIER_META.length - 1}
      aria-valuenow={index}
      aria-valuetext={`${meta.label} — ${meta.description}`}
      onKeyDown={handleKeyDown}
      className="flex w-full items-center justify-center py-1 text-xs text-[var(--text-primary)] outline-none"
    >
      <div className="relative flex h-5 w-44 items-center">
        <div className="h-1 w-full rounded-[var(--radius-pill)] bg-[var(--border-default)]">
          <div
            className="h-1 rounded-[var(--radius-pill)] bg-[var(--accent-primary)] transition-all"
            style={{ width: fillPercent }}
          />
        </div>
        <div className="absolute inset-0 flex items-center justify-between">
          {REASONING_TIER_META.map((item, itemIdx) => {
            const active = itemIdx === index;
            return (
              <button
                key={item.tier}
                type="button"
                tabIndex={-1}
                title={`${item.label}（${item.description}）`}
                aria-label={`${item.label} ${item.description}`}
                onClick={() => setReasoningTier(item.tier)}
                className={`rounded-[var(--radius-pill)] transition ${
                  active
                    ? 'h-3.5 w-3.5 bg-[var(--accent-primary)] shadow-[var(--shadow-sm)]'
                    : itemIdx < index
                      ? 'h-2 w-2 bg-[var(--accent-primary)]'
                      : 'h-2 w-2 bg-[var(--border-strong)] hover:bg-[var(--text-secondary)]'
                }`}
              />
            );
          })}
        </div>
      </div>
    </div>
  );
}
