import type { SlashToolId, SlashToolItem } from '@app/contracts';
import { Compass, Image, ListTodo, Search } from 'lucide-react';

interface SlashToolMenuProps {
  tools: ReadonlyArray<SlashToolItem>;
  highlightedIndex: number;
  onHighlight: (index: number) => void;
  onSelect: (id: SlashToolId) => void;
}

function ToolIcon({ id }: { id: SlashToolId }) {
  if (id === 'search') return <Search className="h-4 w-4 text-[var(--status-info)]" />;
  if (id === 'deep_research') return <Compass className="h-4 w-4 text-[var(--accent-codex)]" />;
  if (id === 'image') return <Image className="h-4 w-4 text-[var(--status-warning)]" />;
  return <ListTodo className="h-4 w-4 text-[var(--status-success)]" />;
}

export function SlashToolMenu({
  tools,
  highlightedIndex,
  onHighlight,
  onSelect,
}: SlashToolMenuProps) {
  if (tools.length === 0) {
    return null;
  }

  return (
    <div
      data-testid="slash-menu"
      role="listbox"
      aria-label="斜杠工具菜单"
      className="absolute bottom-full left-0 z-[var(--z-popover)] mb-2 w-[280px] rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
    >
      {tools.map((tool, index) => {
        const active = index === highlightedIndex;
        return (
          <button
            key={tool.id}
            type="button"
            role="option"
            aria-selected={active}
            onMouseEnter={() => onHighlight(index)}
            onMouseDown={(event) => {
              event.preventDefault();
              onSelect(tool.id);
            }}
            className={`flex w-full items-start gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left transition ${
              active
                ? 'bg-[var(--bg-surface-hover)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
            }`}
          >
            <span className="mt-0.5 shrink-0">
              <ToolIcon id={tool.id} />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-xs font-medium text-[var(--text-primary)]">
                {tool.command}
              </span>
              <span className="block truncate text-[11px] text-[var(--text-tertiary)]">
                {tool.description}
              </span>
            </span>
          </button>
        );
      })}
    </div>
  );
}
