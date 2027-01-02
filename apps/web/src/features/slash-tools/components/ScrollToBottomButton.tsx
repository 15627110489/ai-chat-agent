import { ArrowDown } from 'lucide-react';

interface ScrollToBottomButtonProps {
  onClick: () => void;
}

export function ScrollToBottomButton({ onClick }: ScrollToBottomButtonProps) {
  return (
    <button
      type="button"
      data-testid="scroll-to-bottom-btn"
      onClick={onClick}
      title="回到底部"
      aria-label="回到底部"
      className="absolute bottom-4 left-1/2 z-[var(--z-composer)] flex h-8 w-8 -translate-x-1/2 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-md)] transition hover:bg-[var(--bg-surface-hover)]"
    >
      <ArrowDown className="h-4 w-4" />
    </button>
  );
}
