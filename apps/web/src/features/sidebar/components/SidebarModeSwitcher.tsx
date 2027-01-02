import type { SidebarMode } from '@app/contracts';
import { MessageSquare, TerminalSquare } from 'lucide-react';

interface SidebarModeSwitcherProps {
  mode: SidebarMode;
  onChange: (mode: SidebarMode) => void;
}

export function SidebarModeSwitcher({ mode, onChange }: SidebarModeSwitcherProps) {
  const isChatGpt = mode === 'chatgpt';
  const isCodex = mode === 'codex';

  return (
    <div
      role="tablist"
      aria-label="Sidebar Mode"
      className="grid h-8 grid-cols-2 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] p-0.5"
    >
      <button
        type="button"
        role="tab"
        aria-selected={isChatGpt}
        data-testid="sidebar-mode-chatgpt"
        onClick={() => onChange('chatgpt')}
        className={`flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] text-xs font-medium transition ${
          isChatGpt
            ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <MessageSquare className="h-3.5 w-3.5" />
        <span>ChatGPT</span>
      </button>
      <button
        type="button"
        role="tab"
        aria-selected={isCodex}
        data-testid="sidebar-mode-codex"
        onClick={() => onChange('codex')}
        className={`flex items-center justify-center gap-1.5 rounded-[var(--radius-sm)] text-xs font-medium transition ${
          isCodex
            ? 'bg-[var(--bg-elevated)] text-[var(--accent-codex)] shadow-[var(--shadow-sm)]'
            : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
        }`}
      >
        <TerminalSquare className="h-3.5 w-3.5" />
        <span>Codex</span>
      </button>
    </div>
  );
}
