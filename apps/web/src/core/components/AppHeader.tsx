import { MessageSquarePlus, Moon, PanelLeftOpen, PanelRight, Sun } from 'lucide-react';
import type { ThemeMode } from '../styles/theme';

interface AppHeaderProps {
  title: string;
  sidebarCollapsed: boolean;
  theme: ThemeMode;
  onExpandSidebar: () => void;
  onNewSession: () => void;
  onToggleTheme: () => void;
  onToggleWorkbench: () => void;
}

export function AppHeader({
  title,
  sidebarCollapsed,
  theme,
  onExpandSidebar,
  onNewSession,
  onToggleTheme,
  onToggleWorkbench,
}: AppHeaderProps) {
  return (
    <header className="flex h-11 items-center justify-between border-b border-[var(--border-subtle)] px-4 text-xs">
      <div className="flex min-w-0 items-center gap-2">
        {sidebarCollapsed ? (
          <>
            <button
              type="button"
              data-testid="sidebar-toggle-btn"
              onClick={onExpandSidebar}
              title="展开侧边栏"
              className="rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              data-testid="new-chat-btn"
              onClick={onNewSession}
              title="新建对话"
              className="rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <MessageSquarePlus className="h-3.5 w-3.5" />
            </button>
          </>
        ) : null}
        <div className="truncate font-medium text-[var(--text-primary)]">{title}</div>
      </div>

      <div className="flex items-center gap-2">
        <button
          type="button"
          data-testid="theme-toggle-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
        </button>
        <button
          type="button"
          onClick={onToggleWorkbench}
          className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <PanelRight className="h-3.5 w-3.5" />
          <span>工作台</span>
        </button>
      </div>
    </header>
  );
}
