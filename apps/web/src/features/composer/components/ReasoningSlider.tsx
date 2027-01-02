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
      className="flex items-center gap-2 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)]"
    >
      <span className="shrink-0 text-[11px] font-medium text-[var(--text-secondary)]">
        {meta.label}
      </span>
      <div className="relative flex h-4 w-20 items-center">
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
                    ? 'h-3 w-3 bg-[var(--accent-primary)] shadow-[var(--shadow-sm)]'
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
