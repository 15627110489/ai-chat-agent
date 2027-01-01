import { ChevronDown, ChevronRight, Sparkles } from 'lucide-react';
import { useState } from 'react';

interface ReasoningCardProps {
  text: string;
  defaultOpen?: boolean;
}

export function ReasoningCard({ text, defaultOpen = false }: ReasoningCardProps) {
  const [open, setOpen] = useState(defaultOpen);

  return (
    <div className="mb-2 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/60">
      <button
        type="button"
        data-testid="reasoning-toggle"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-400 hover:bg-zinc-800/60 hover:text-zinc-200"
      >
        <Sparkles className="h-3.5 w-3.5 text-amber-400" />
        <span>思考过程</span>
        <span className="ml-auto">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>
      {open ? (
        <div className="border-t border-zinc-800 px-3 py-2 text-xs leading-relaxed whitespace-pre-wrap text-zinc-400">
          {text}
        </div>
      ) : null}
    </div>
  );
}
