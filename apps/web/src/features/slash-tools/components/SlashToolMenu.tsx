import type { SlashToolId, SlashToolItem } from '@app/contracts';
import type { SlashActionId, SlashActionItem } from '../logic';

interface SlashToolMenuProps {
  tools: SlashToolItem[];
  actions?: SlashActionItem[];
  highlightedIndex: number;
  onHighlight: (index: number) => void;
  onSelect: (toolId: SlashToolId) => void;
  onSelectAction?: (actionId: SlashActionId) => void;
}

export function SlashToolMenu({
  tools,
  actions = [],
  highlightedIndex,
  onHighlight,
  onSelect,
  onSelectAction,
}: SlashToolMenuProps) {
  return (
    <div
      role="listbox"
      data-testid="slash-menu"
      aria-label="斜杠工具与指令菜单"
      className="absolute right-0 bottom-full left-0 z-[var(--z-popover)] mb-2 max-h-72 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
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
            onClick={() => onSelect(tool.id)}
            className={`flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-xs transition ${
              active
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--accent-codex)]">
              {tool.command}
            </span>
            <span className="min-w-0 truncate text-[var(--text-secondary)]">{tool.description}</span>
          </button>
        );
      })}
      {actions.length > 0 && onSelectAction ? (
        <>
          <div className="my-1 border-t border-[var(--border-subtle)] px-2.5 pt-1 text-[10.5px] font-medium text-[var(--text-tertiary)]">
            快捷指令
          </div>
          {actions.map((action) => (
            <button
              key={action.id}
              type="button"
              onClick={() => onSelectAction(action.id)}
              className="flex w-full items-center gap-3 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <span className="shrink-0 font-mono text-[11px] font-semibold text-[var(--text-primary)]">
                {action.command}
              </span>
              <span className="min-w-0 truncate text-[var(--text-tertiary)]">{action.description}</span>
            </button>
          ))}
        </>
      ) : null}
    </div>
  );
}
