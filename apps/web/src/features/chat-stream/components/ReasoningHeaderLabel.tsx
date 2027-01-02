import { Loader2, Sparkles } from 'lucide-react';
import { formatReasoningHeader } from '../logic';

interface ReasoningHeaderLabelProps {
  isThinking: boolean;
  elapsedMs?: number | null;
}

export function ReasoningHeaderLabel({ isThinking, elapsedMs }: ReasoningHeaderLabelProps) {
  return (
    <>
      {isThinking ? (
        <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--status-info)]" />
      ) : (
        <Sparkles className="h-3.5 w-3.5 text-[var(--status-warning)]" />
      )}
      <span className="tabular-nums">{formatReasoningHeader(isThinking, elapsedMs)}</span>
    </>
  );
}
