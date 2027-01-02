import { ChevronDown, ChevronRight, Loader2, Sparkles } from 'lucide-react';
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
    return `${seconds.toFixed(1)}s`;
  }
  const totalSeconds = Math.floor(seconds);
  return `${Math.floor(totalSeconds / 60)}m ${String(totalSeconds % 60).padStart(2, '0')}s`;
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
      ? `Thinking... ${formatted}`
      : 'Thinking...'
    : formatted
      ? `Thought for ${formatted}`
      : '思考过程';

  return (
    <div
      data-testid="reasoning-card"
      className="mb-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <button
        type="button"
        data-testid="reasoning-toggle"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-9 w-full items-center gap-2 px-3 text-left text-xs text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        {isStreaming ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--status-info)]" />
        ) : (
          <Sparkles className="h-3.5 w-3.5 text-[var(--status-warning)]" />
        )}
        <span className="tabular-nums font-medium">{label}</span>
        <span className="ml-auto">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>
      <div
        className={`grid transition-[grid-template-rows] duration-200 ${
          open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr]'
        }`}
      >
        <div className="overflow-hidden">
          <div className="border-t border-[var(--border-subtle)] px-3 py-2">
            <div className="border-l-2 border-[var(--border-default)] pl-3 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
              {text}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
