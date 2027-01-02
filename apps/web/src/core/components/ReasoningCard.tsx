import { ChevronRight, Loader2 } from 'lucide-react';
import { useState } from 'react';

interface ReasoningCardProps {
  text: string;
  defaultOpen?: boolean;
  isStreaming?: boolean;
  elapsedMs?: number | null;
}

function formatElapsed(elapsedMs?: number | null): string | null {
  if (elapsedMs === undefined || elapsedMs === null || elapsedMs <= 0) {
    return null;
  }
  const seconds = Math.max(0.1, elapsedMs / 1000);
  if (seconds < 60) {
    return `${seconds.toFixed(1)}秒`;
  }
  const totalSeconds = Math.floor(seconds);
  return `${Math.floor(totalSeconds / 60)}分 ${String(totalSeconds % 60).padStart(2, '0')}秒`;
}

export function ReasoningCard({
  text,
  defaultOpen = false,
  isStreaming = false,
  elapsedMs = null,
}: ReasoningCardProps) {
  const [open, setOpen] = useState(defaultOpen);
  const formatted = formatElapsed(elapsedMs);
  const label = isStreaming
    ? formatted
      ? `思考中... ${formatted}`
      : '思考中...'
    : formatted
      ? `用时 ${formatted}`
      : '思考过程';

  return (
    <div data-testid="reasoning-card" className="mb-1.5">
      <button
        type="button"
        data-testid="reasoning-toggle"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="inline-flex h-7 items-center gap-1 rounded-[var(--radius-xs)] px-1 text-left text-[12.5px] text-[var(--text-tertiary)] transition hover:text-[var(--text-secondary)]"
      >
        {isStreaming ? <Loader2 className="h-3 w-3 animate-spin" /> : null}
        <span className="tabular-nums">{label}</span>
        <ChevronRight
          className={`h-3.5 w-3.5 transition-transform duration-150 ${open ? 'rotate-90' : ''}`}
        />
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-200 ${
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className="mt-1 mb-2 ml-1.5 border-l-2 border-[var(--border-strong)] pl-3 text-[13px] leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
            {text}
          </div>
        </div>
      </div>
    </div>
  );
}
