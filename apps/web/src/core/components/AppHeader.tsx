import { PanelLeftOpen, PanelRight, SquarePen } from 'lucide-react';
import type { ReactNode } from 'react';

interface AppHeaderProps {
  title: string;
  sidebarCollapsed: boolean;
  rightActions?: ReactNode;
  onExpandSidebar: () => void;
  onNewSession: () => void;
  onToggleWorkbench: () => void;
}

export function AppHeader({
  title,
  sidebarCollapsed,
  rightActions,
  onExpandSidebar,
  onNewSession,
  onToggleWorkbench,
}: AppHeaderProps) {
  return (
    <header className="flex h-11 shrink-0 items-center justify-between bg-[var(--bg-canvas)] px-4 text-[13px]">
      <div className="flex min-w-0 items-center gap-1.5">
        {sidebarCollapsed ? (
          <>
            <button
              type="button"
              data-testid="sidebar-toggle-btn"
              onClick={onExpandSidebar}
              title="展开侧边栏"
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftOpen className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="new-chat-btn"
              onClick={onNewSession}
              title="新建对话"
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <SquarePen className="h-4 w-4" />
            </button>
          </>
        ) : null}
        <div className="truncate font-medium text-[var(--text-primary)]">{title}</div>
      </div>

      <div className="flex items-center gap-1">
        {rightActions}
        <button
          type="button"
          onClick={onToggleWorkbench}
          title="切换右侧工作台"
          className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <PanelRight className="h-4 w-4" />
        </button>
      </div>
    </header>
  );
}
