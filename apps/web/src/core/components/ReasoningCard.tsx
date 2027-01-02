import { ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import { useState } from 'react';

interface ReasoningCardProps {
  text: string;
  defaultOpen?: boolean;
}

export function ReasoningCard({ text, defaultOpen = false }: ReasoningCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="mb-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <button
        type="button"
        data-testid="reasoning-toggle"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        <Sparkles className="h-3.5 w-3.5 text-[var(--status-warning)]" />
        <span>思考过程</span>
        <span className="ml-auto">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>
      {open ? (
        <div className="border-t border-[var(--border-subtle)] px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-[var(--text-secondary)]">
          {text}
        </div>
      ) : null}
    </div>
  );
}
