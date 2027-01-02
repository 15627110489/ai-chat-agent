import type { SessionSummary } from '@app/contracts';
import {
  ChevronDown,
  ChevronRight,
  FolderGit2,
  MessageSquarePlus,
  PanelLeftClose,
  Search,
  Settings,
} from 'lucide-react';
import { groupCodexSessions, groupSessionsForSidebar } from '../grouping';
import { useSidebarStore } from '../store';
import { SidebarModeSwitcher } from './SidebarModeSwitcher';
import { SidebarSessionRow } from './SidebarSessionRow';

interface DesktopSidebarProps {
  sessions: SessionSummary[];
  currentSessionId: string | null;
  engineMode: string;
  isStreaming: boolean;
  onNewSession: () => void;
  onSelectSession: (sessionId: string) => void;
  onTogglePin: (session: SessionSummary) => void;
  onRenameSession: (sessionId: string, title: string) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenSettings: () => void;
}

export function DesktopSidebar({
  sessions,
  currentSessionId,
  engineMode,
  isStreaming,
  onNewSession,
  onSelectSession,
  onTogglePin,
  onRenameSession,
  onDeleteSession,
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
  const codexGroups = groupCodexSessions(sessions, searchQuery, currentSessionId, isStreaming);

  return (
    <aside
      data-testid="sidebar-root"
      className="flex h-full w-[260px] shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)]"
    >
      <div className="space-y-2 px-2 pt-2 pb-2">
        <div className="flex h-9 items-center justify-between px-1">
          <button
            type="button"
            data-testid="sidebar-toggle-btn"
            onClick={toggleCollapsed}
            title="收起侧边栏"
            className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={toggleSearch}
              title="搜索对话"
              className={`rounded-[var(--radius-sm)] p-1.5 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] ${
                searchOpen
                  ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)]'
              }`}
            >
              <Search className="h-4 w-4" />
            </button>
            <button
              type="button"
              data-testid="new-chat-btn"
              onClick={onNewSession}
              title="新建对话"
              className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <MessageSquarePlus className="h-4 w-4" />
            </button>
          </div>
        </div>

        <SidebarModeSwitcher mode={mode} onChange={setMode} />

        {searchOpen ? (
          <input
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="搜索对话标题…"
            aria-label="搜索对话"
            autoFocus
            className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]"
          />
        ) : null}
      </div>

      <div className="flex-1 space-y-3 overflow-y-auto px-2 pb-3">
        {mode === 'chatgpt' ? (
          <>
            {grouped.pinned.length > 0 ? (
              <section>
                <div className="px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--text-tertiary)]">
                  Pinned
                </div>
                <div className="space-y-0.5">
                  {grouped.pinned.map((session) => (
                    <SidebarSessionRow
                      key={session.id}
                      session={session}
                      active={session.id === currentSessionId}
                      onSelect={onSelectSession}
                      onTogglePin={onTogglePin}
                      onRename={onRenameSession}
                      onDelete={onDeleteSession}
                    />
                  ))}
                </div>
              </section>
            ) : null}

            <section>
              <button
                type="button"
                onClick={toggleProjectsExpanded}
                className="flex h-7 w-full items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-xs font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
              >
                {projectsExpanded ? (
                  <ChevronDown className="h-3.5 w-3.5" />
                ) : (
                  <ChevronRight className="h-3.5 w-3.5" />
                )}
                <span>Projects</span>
              </button>
              {projectsExpanded ? (
                grouped.projects.length > 0 ? (
                  <div className="space-y-1">
                    {grouped.projects.map((bucket) => (
                      <div key={bucket.projectId} className="space-y-0.5">
                        <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-[var(--text-secondary)]">
                          <FolderGit2 className="h-3.5 w-3.5 text-[var(--accent-codex)]" />
                          <span className="truncate">{bucket.projectId}</span>
                        </div>
                        {bucket.sessions.map((session) => (
                          <SidebarSessionRow
                            key={session.id}
                            session={session}
                            active={session.id === currentSessionId}
                            onSelect={onSelectSession}
                            onTogglePin={onTogglePin}
                            onRename={onRenameSession}
                            onDelete={onDeleteSession}
                          />
                        ))}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="px-2.5 py-1 text-xs text-[var(--text-tertiary)]">
                    暂无项目分组（S07 接入）
                  </div>
                )
              ) : null}
            </section>

            {grouped.recent.map((bucket) => (
              <section key={bucket.key}>
                <div className="px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--text-tertiary)]">
                  {bucket.label}
                </div>
                <div className="space-y-0.5">
                  {bucket.sessions.map((session) => (
                    <SidebarSessionRow
                      key={session.id}
                      session={session}
                      active={session.id === currentSessionId}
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
          <>
            <section>
              <div className="px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--text-tertiary)]">
                Active Tasks
              </div>
              {codexGroups.activeTasks.length > 0 ? (
                <div className="space-y-0.5">
                  {codexGroups.activeTasks.map((session) => (
                    <SidebarSessionRow
                      key={session.id}
                      session={session}
                      active={session.id === currentSessionId}
                      showSandboxBadge
                      running
                      onSelect={onSelectSession}
                      onTogglePin={onTogglePin}
                      onRename={onRenameSession}
                      onDelete={onDeleteSession}
                    />
                  ))}
                </div>
              ) : (
                <div className="px-2.5 py-1 text-xs text-[var(--text-tertiary)]">
                  当前无运行中任务
                </div>
              )}
            </section>

            <section>
              <div className="px-2.5 pt-2 pb-1 text-xs font-medium text-[var(--text-tertiary)]">
                Worktrees / Sessions
              </div>
              <div className="space-y-0.5">
                {codexGroups.worktreeSessions.map((session) => (
                  <SidebarSessionRow
                    key={session.id}
                    session={session}
                    active={session.id === currentSessionId}
                    showSandboxBadge
                    onSelect={onSelectSession}
                    onTogglePin={onTogglePin}
                    onRename={onRenameSession}
                    onDelete={onDeleteSession}
                  />
                ))}
              </div>
            </section>
          </>
        )}
      </div>

      <div className="flex h-[52px] shrink-0 items-center gap-2 border-t border-[var(--border-subtle)] px-2.5">
        <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-codex-subtle)] text-xs font-semibold text-[var(--accent-codex)]">
          AI
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-medium text-[var(--text-primary)]">
            AI Chat Agent
          </div>
          <div className="flex items-center gap-1 truncate text-[11px] text-[var(--text-tertiary)]">
            <span className="h-1.5 w-1.5 rounded-[var(--radius-pill)] bg-[var(--status-success)]" />
            <span>{engineMode === 'mock' ? 'Mock · Replay' : 'Codex SDK · Ready'}</span>
          </div>
        </div>
        <button
          type="button"
          data-testid="settings-button"
          onClick={onOpenSettings}
          title="设置与引擎状态"
          className="rounded-[var(--radius-sm)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <Settings className="h-4 w-4" />
        </button>
      </div>
    </aside>
  );
}
