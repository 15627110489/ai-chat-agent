import { ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getTierMeta } from '../logic';
import { useComposerStore } from '../store';
import { ReasoningSlider } from './ReasoningSlider';

export function ReasoningEffortPopover() {
  const reasoningTier = useComposerStore((s) => s.reasoningTier);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const meta = getTierMeta(reasoningTier);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="reasoning-effort-trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        <span>思考: {meta.label}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="推理强度"
          className="absolute right-0 bottom-full z-[var(--z-popover)] mb-2 w-60 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-md)]"
        >
          <div className="mb-2 text-center">
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              {meta.label}
            </div>
            <div className="text-[11.5px] text-[var(--text-tertiary)]">
              {meta.description}
            </div>
          </div>
          <div className="flex justify-center">
            <ReasoningSlider />
          </div>
        </div>
      ) : null}
    </div>
  );
}
