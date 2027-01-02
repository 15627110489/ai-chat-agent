import type { SlashToolId } from '@app/contracts';
import { X } from 'lucide-react';
import { DEFAULT_SLASH_TOOLS } from '../logic';

interface SlashToolTagsProps {
  selectedTools: ReadonlyArray<SlashToolId>;
  onRemove: (id: SlashToolId) => void;
}

export function SlashToolTags({ selectedTools, onRemove }: SlashToolTagsProps) {
  if (selectedTools.length === 0) {
    return null;
  }

  return (
    <div className="mb-2 flex flex-wrap gap-1.5">
      {selectedTools.map((id) => {
        const meta = DEFAULT_SLASH_TOOLS.find((tool) => tool.id === id);
        if (!meta) {
          return null;
        }
        return (
          <span
            key={id}
            className="inline-flex items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--accent-codex)] bg-[var(--accent-codex-subtle)] px-2 py-0.5 text-[11px] font-medium text-[var(--accent-codex)]"
          >
            <span>{meta.command}</span>
            <button
              type="button"
              aria-label={`移除 ${meta.command}`}
              onClick={() => onRemove(id)}
              className="hover:opacity-75"
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        );
      })}
    </div>
  );
}
