import { Share2 } from 'lucide-react';

export function ShareTriggerButton({ onClick }: { onClick: () => void }) {
  return (
    <button
      type="button"
      data-testid="share-btn"
      onClick={onClick}
      title="分享对话快照"
      className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
    >
      <Share2 className="h-3.5 w-3.5" />
      <span>分享</span>
    </button>
  );
}
