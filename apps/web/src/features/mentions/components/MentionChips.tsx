import { FileText, MessageSquare, X } from 'lucide-react';
import type { MentionItem } from '../logic';

export function MentionChips({
  mentions,
  onRemove,
}: {
  mentions: MentionItem[];
  onRemove: (id: string) => void;
}) {
  if (mentions.length === 0) return null;
  return (
    <div data-testid="mention-chips" className="mb-2 flex flex-wrap gap-1.5">
      {mentions.map((item) => (
        <span
          key={item.id}
          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--accent-codex-subtle)] px-2 py-0.5 text-[11.5px] text-[var(--accent-codex)]"
        >
          {item.kind === 'file' ? (
            <FileText className="h-3 w-3" />
          ) : (
            <MessageSquare className="h-3 w-3" />
          )}
          <span className="max-w-44 truncate">@{item.label}</span>
          <button
            type="button"
            onClick={() => onRemove(item.id)}
            className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3 w-3" />
          </button>
        </span>
      ))}
    </div>
  );
}
