import type { SessionSummary } from '@app/contracts';
import { Folder, Plus } from 'lucide-react';
import { useState } from 'react';
import type { ProjectSessionBucket } from '../grouping';
import { SidebarSessionRow } from './SidebarSessionRow';

export interface SidebarProjectItem {
  id: string;
  name: string;
}

const MAX_VISIBLE_PROJECT_SESSIONS = 5;

interface SidebarProjectsSectionProps {
  expanded: boolean;
  projects: SidebarProjectItem[];
  buckets: ProjectSessionBucket[];
  currentSessionId: string | null;
  onToggleExpanded: () => void;
  onOpenProjectsModal?: () => void;
  onNewProjectSession?: (projectId: string) => void;
  onSelectSession: (sessionId: string) => void;
  onTogglePin: (session: SessionSummary) => void;
  onRenameSession: (sessionId: string, title: string) => void;
  onDeleteSession: (sessionId: string) => void;
}

export function SidebarProjectsSection({
  expanded,
  projects,
  buckets,
  currentSessionId,
  onToggleExpanded,
  onOpenProjectsModal,
  onNewProjectSession,
  onSelectSession,
  onTogglePin,
  onRenameSession,
  onDeleteSession,
}: SidebarProjectsSectionProps) {
  const [expandedProjects, setExpandedProjects] = useState<Record<string, boolean>>({});
  const projectIds = Array.from(
    new Set([...projects.map((p) => p.id), ...buckets.map((b) => b.projectId)]),
  );

  const toggleProjectList = (projectId: string) => {
    setExpandedProjects((prev) => ({ ...prev, [projectId]: !prev[projectId] }));
  };

  return (
    <section>
      <div className="flex items-center px-2 pt-2 pb-1">
        <button
          type="button"
          onClick={onToggleExpanded}
          className="flex-1 text-left text-[12px] font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
        >
          项目
        </button>
        {onOpenProjectsModal ? (
          <button
            type="button"
            data-testid="projects-manage-btn"
            onClick={onOpenProjectsModal}
            title="管理项目"
            className="rounded-[var(--radius-xs)] px-1.5 py-0.5 text-[11px] text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            管理
          </button>
        ) : null}
      </div>

      {expanded ? (
        projectIds.length > 0 ? (
          <div className="space-y-1">
            {projectIds.map((projectId) => {
              const meta = projects.find((p) => p.id === projectId);
              const bucketSessions = buckets.find((b) => b.projectId === projectId)?.sessions ?? [];
              const showAll = Boolean(expandedProjects[projectId]);
              const visibleSessions = showAll
                ? bucketSessions
                : bucketSessions.slice(0, MAX_VISIBLE_PROJECT_SESSIONS);
              const hasMore = bucketSessions.length > MAX_VISIBLE_PROJECT_SESSIONS;

              return (
                <div key={projectId} className="space-y-0.5">
                  <div className="group flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-2 text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]">
                    <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                    <span className="sidebar-title-fade min-w-0 flex-1 overflow-hidden whitespace-nowrap font-medium">
                      {meta?.name ?? projectId}
                    </span>
                    {onNewProjectSession ? (
                      <button
                        type="button"
                        onClick={() => onNewProjectSession(projectId)}
                        title="在此项目新建对话"
                        className="rounded-[var(--radius-xs)] p-0.5 text-[var(--text-tertiary)] opacity-0 transition group-hover:opacity-100 hover:bg-[var(--bg-surface-active)] hover:text-[var(--text-primary)]"
                      >
                        <Plus className="h-3.5 w-3.5" />
                      </button>
                    ) : null}
                  </div>
                  {visibleSessions.map((session) => (
                    <SidebarSessionRow
                      key={session.id}
                      session={session}
                      active={session.id === currentSessionId}
                      indented
                      onSelect={onSelectSession}
                      onTogglePin={onTogglePin}
                      onRename={onRenameSession}
                      onDelete={onDeleteSession}
                    />
                  ))}
                  {hasMore ? (
                    <button
                      type="button"
                      onClick={() => toggleProjectList(projectId)}
                      className="h-7 w-full rounded-[var(--radius-sm)] pl-6 text-left text-[12px] text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-secondary)]"
                    >
                      {showAll ? '收起' : `展开显示（余 ${bucketSessions.length - MAX_VISIBLE_PROJECT_SESSIONS} 条）`}
                    </button>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div className="px-2 py-1 text-[12px] text-[var(--text-tertiary)]">
            暂无项目，点击“管理”创建
          </div>
        )
      ) : null}
    </section>
  );
}
