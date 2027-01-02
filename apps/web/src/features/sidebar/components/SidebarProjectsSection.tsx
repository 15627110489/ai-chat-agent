import type { SessionSummary } from '@app/contracts';
import { ChevronDown, ChevronRight, FolderGit2, MessageSquarePlus } from 'lucide-react';
import type { ProjectSessionBucket } from '../grouping';
import { SidebarSessionRow } from './SidebarSessionRow';

export interface SidebarProjectItem {
  id: string;
  name: string;
}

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
  const projectIds = Array.from(
    new Set([...projects.map((p) => p.id), ...buckets.map((b) => b.projectId)]),
  );

  return (
    <section>
      <div className="flex items-center px-2.5">
        <button
          type="button"
          onClick={onToggleExpanded}
          className="flex h-7 flex-1 items-center gap-1 rounded-[var(--radius-sm)] text-xs font-medium text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
        >
          {expanded ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
          <span>Projects</span>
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
              const bucket = buckets.find((b) => b.projectId === projectId);
              return (
                <div key={projectId} className="space-y-0.5">
                  <div className="flex items-center gap-1.5 px-2.5 py-1 text-xs text-[var(--text-secondary)]">
                    <FolderGit2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-codex)]" />
                    <span className="min-w-0 flex-1 truncate">{meta?.name ?? projectId}</span>
                    {onNewProjectSession ? (
                      <button
                        type="button"
                        onClick={() => onNewProjectSession(projectId)}
                        title="在此项目新建对话"
                        className="rounded-[var(--radius-xs)] p-0.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                      >
                        <MessageSquarePlus className="h-3 w-3" />
                      </button>
                    ) : null}
                  </div>
                  {(bucket?.sessions ?? []).map((session) => (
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
              );
            })}
          </div>
        ) : (
          <div className="px-2.5 py-1 text-xs text-[var(--text-tertiary)]">暂无项目，点击“管理”创建</div>
        )
      ) : null}
    </section>
  );
}
