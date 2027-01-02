import { FileText, MessageSquare } from 'lucide-react';
import type { MentionItem } from '../logic';

export function MentionMenu({
  items,
  onSelect,
}: {
  items: MentionItem[];
  onSelect: (item: MentionItem) => void;
}) {
  if (items.length === 0) return null;
  return (
    <div
      data-testid="mention-menu"
      className="absolute right-0 bottom-full left-0 z-[var(--z-popover)] mb-2 max-h-60 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
    >
      <div className="mb-1 px-2 text-[11px] font-medium text-[var(--text-tertiary)]">
        引用项目文件或历史对话
      </div>
      {items.map((item) => (
        <button
          key={item.id}
          type="button"
          onClick={() => onSelect(item)}
          className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          {item.kind === 'file' ? (
            <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--accent-codex)]" />
          ) : (
            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
          )}
          <span className="truncate">{item.label}</span>
          <span className="ml-auto shrink-0 text-[11px] text-[var(--text-tertiary)]">
            {item.kind === 'file' ? '文件' : '对话'}
          </span>
        </button>
      ))}
    </div>
  );
}
