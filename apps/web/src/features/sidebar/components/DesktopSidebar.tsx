import type { SessionSummary } from '@app/contracts';
import {
  Moon,
  PanelLeftClose,
  Search,
  Settings,
  SquarePen,
  Sun,
} from 'lucide-react';
import type { ReactNode } from 'react';
import { groupSessionsForSidebar } from '../grouping';
import { useSidebarStore } from '../store';
import { SidebarModeSwitcher } from './SidebarModeSwitcher';
import { SidebarProjectsSection, type SidebarProjectItem } from './SidebarProjectsSection';
import { SidebarSessionRow } from './SidebarSessionRow';

interface DesktopSidebarProps {
  sessions: SessionSummary[];
  currentSessionId: string | null;
  engineMode: string;
  isStreaming: boolean;
  theme: 'light' | 'dark';
  projects?: SidebarProjectItem[];
  extraNav?: ReactNode;
  onNewSession: () => void;
  onNewProjectSession?: (projectId: string) => void;
  onOpenProjectsModal?: () => void;
  onSelectSession: (sessionId: string) => void;
  onTogglePin: (session: SessionSummary) => void;
  onRenameSession: (sessionId: string, title: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onToggleTheme: () => void;
  onOpenSettings: () => void;
}

const TIME_LABEL_ZH: Record<string, string> = {
  Today: '今天',
  Yesterday: '昨天',
  'Previous 7 Days': '过去 7 天',
  'Previous 30 Days': '过去 30 天',
  Older: '更早',
};

export function DesktopSidebar({
  sessions,
  currentSessionId,
  engineMode,
  isStreaming,
  theme,
  projects = [],
  extraNav,
  onNewSession,
  onNewProjectSession,
  onOpenProjectsModal,
  onSelectSession,
  onTogglePin,
  onRenameSession,
  onDeleteSession,
  onToggleTheme,
  onOpenSettings,
}: DesktopSidebarProps) {
  const {
    mode,
    collapsed,
    searchOpen,
    searchQuery,
    projectsExpanded,
    setMode,
    toggleCollapsed,
    toggleSearch,
    setSearchQuery,
    toggleProjectsExpanded,
  } = useSidebarStore();

  if (collapsed) {
    return null;
  }

  const grouped = groupSessionsForSidebar(sessions, { query: searchQuery });
  const flatRecent = sessions
    .filter((s) => !s.is_archived && !s.is_pinned)
    .filter((s) => !searchQuery.trim() || s.title.toLowerCase().includes(searchQuery.trim().toLowerCase()))
    .sort((a, b) => b.updated_at.localeCompare(a.updated_at));

  return (
    <aside
      data-testid="sidebar-root"
      className="flex h-full w-64 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]"
    >
      <div className="space-y-1 px-2.5 pt-2.5 pb-1">
        <div className="flex h-8 items-center justify-between">
          <SidebarModeSwitcher mode={mode} onChange={setMode} />
          <div className="flex items-center gap-0.5">
            <button
              type="button"
              onClick={toggleSearch}
              title="搜索对话"
              className={`flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] ${
                searchOpen
                  ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="sidebar-toggle-btn"
              onClick={toggleCollapsed}
              title="收起侧边栏"
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelLeftClose className="h-4 w-4" />
            </button>
          </div>
        </div>

        <button
          type="button"
          data-testid="new-chat-btn"
          onClick={onNewSession}
          className="flex h-8 w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <SquarePen className="h-4 w-4 text-[var(--text-secondary)]" />
          <span>新聊天</span>
        </button>

        {extraNav}

        {searchOpen ? (
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索对话标题…"
            aria-label="搜索对话"
            autoFocus
            className="mt-1 h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]"
          />
        ) : null}
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto px-2 pb-3">
        {grouped.pinned.length > 0 ? (
          <section>
            <div className="px-2 pt-2 pb-1 text-[12px] font-medium text-[var(--text-tertiary)]">
              置顶
            </div>
            <div className="space-y-0.5">
              {grouped.pinned.map((session) => (
                <SidebarSessionRow
                  key={session.id}
                  session={session}
                  active={session.id === currentSessionId}
                  running={isStreaming && session.id === currentSessionId}
                  onSelect={onSelectSession}
                  onTogglePin={onTogglePin}
                  onRename={onRenameSession}
                  onDelete={onDeleteSession}
                />
              ))}
            </div>
          </section>
        ) : null}

        {mode === 'codex' ? (
          <>
            <SidebarProjectsSection
              expanded={projectsExpanded}
              projects={projects}
              buckets={grouped.projects}
              currentSessionId={currentSessionId}
              onToggleExpanded={toggleProjectsExpanded}
              onOpenProjectsModal={onOpenProjectsModal}
              onNewProjectSession={onNewProjectSession}
              onSelectSession={onSelectSession}
              onTogglePin={onTogglePin}
              onRenameSession={onRenameSession}
              onDeleteSession={onDeleteSession}
            />

            {grouped.recent.map((bucket) => (
              <section key={bucket.key}>
                <div className="px-2 pt-2 pb-1 text-[12px] font-medium text-[var(--text-tertiary)]">
                  {TIME_LABEL_ZH[bucket.label] ?? bucket.label}
                </div>
                <div className="space-y-0.5">
                  {bucket.sessions.map((session) => (
                    <SidebarSessionRow
                      key={session.id}
                      session={session}
                      active={session.id === currentSessionId}
                      running={isStreaming && session.id === currentSessionId}
                      onSelect={onSelectSession}
                      onTogglePin={onTogglePin}
                      onRename={onRenameSession}
                      onDelete={onDeleteSession}
                    />
                  ))}
                </div>
              </section>
            ))}
          </>
        ) : (
          <section>
            <div className="px-2 pt-2 pb-1 text-[12px] font-medium text-[var(--text-tertiary)]">
              聊天记录
            </div>
            <div className="space-y-0.5">
              {flatRecent.map((session) => (
                <SidebarSessionRow
                  key={session.id}
                  session={session}
                  active={session.id === currentSessionId}
                  running={isStreaming && session.id === currentSessionId}
                  onSelect={onSelectSession}
                  onTogglePin={onTogglePin}
                  onRename={onRenameSession}
                  onDelete={onDeleteSession}
                />
              ))}
            </div>
          </section>
        )}
      </div>

      <div className="flex h-12 shrink-0 items-center gap-1 border-t border-[var(--border-subtle)] px-2">
        <button
          type="button"
          data-testid="settings-button"
          onClick={onOpenSettings}
          title="设置"
          className="flex min-w-0 flex-1 items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span className="truncate font-medium text-[var(--text-primary)]">设置</span>
          <span className="ml-auto shrink-0 text-[11px] text-[var(--text-tertiary)]">
            {engineMode === 'mock' ? 'Mock' : 'Codex'}
          </span>
        </button>
        <button
          type="button"
          data-testid="theme-toggle-btn"
          onClick={onToggleTheme}
          title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
        </button>
      </div>
    </aside>
  );
}
