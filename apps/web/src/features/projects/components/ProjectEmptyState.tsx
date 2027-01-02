import type { Project, SessionSummary } from '@app/contracts';
import { ChevronDown, Folder, History, Plus } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

export function formatProjectEmptyHeading(projectName?: string | null): string {
  const trimmed = (projectName ?? '').trim();
  return trimmed ? `我们应该在 ${trimmed} 中做些什么？` : '有什么可以帮你的？';
}

function CubeIcon() {
  return (
    <svg
      width="36"
      height="36"
      viewBox="0 0 36 36"
      fill="none"
      aria-hidden="true"
      className="mb-3 text-[var(--text-secondary)]"
    >
      <path d="M18 4L30 11V25L18 32L6 25V11L18 4Z" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
      <path d="M18 18L30 11M18 18L6 11M18 18V32" stroke="currentColor" strokeWidth="1.5" strokeLinejoin="round" />
    </svg>
  );
}

interface ProjectEmptyStateProps {
  activeProject: Project | null;
  projects: Project[];
  recentSessions: SessionSummary[];
  onSelectSession: (sessionId: string) => void;
  onSelectProject: (projectId: string | null) => void;
  onOpenCreateProject: () => void;
}

export function ProjectEmptyState({
  activeProject,
  projects,
  recentSessions,
  onSelectSession,
  onSelectProject,
  onOpenCreateProject,
}: ProjectEmptyStateProps) {
  const [openPill, setOpenPill] = useState<'recent' | 'project' | null>(null);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!openPill) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpenPill(null);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [openPill]);

  if (!activeProject) {
    return (
      <h1 className="mb-6 text-[25px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
        {formatProjectEmptyHeading(null)}
      </h1>
    );
  }

  const projectSessions = recentSessions
    .filter((s) => !s.is_archived && s.project_id === activeProject.id)
    .slice(0, 5);

  return (
    <div ref={ref} className="mb-3 flex w-full max-w-[740px] flex-col items-center px-6">
      <CubeIcon />
      <h1
        data-testid="project-empty-heading"
        className="mb-5 text-center text-[25px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]"
      >
        {formatProjectEmptyHeading(activeProject.name)}
      </h1>

      <div className="flex w-full items-center gap-2">
        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPill((prev) => (prev === 'recent' ? null : 'recent'))}
            className="flex h-7 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <History className="h-3.5 w-3.5" />
            <span>最近对话</span>
            <ChevronDown className="h-3 w-3" />
          </button>
          {openPill === 'recent' ? (
            <div className="absolute top-full left-0 z-[var(--z-popover)] mt-1 w-60 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-md)]">
              {projectSessions.length === 0 ? (
                <div className="px-2.5 py-2 text-[12px] text-[var(--text-tertiary)]">暂无该项目历史对话</div>
              ) : (
                projectSessions.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setOpenPill(null);
                      onSelectSession(s.id);
                    }}
                    className="block w-full truncate rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    {s.title}
                  </button>
                ))
              )}
            </div>
          ) : null}
        </div>

        <div className="relative">
          <button
            type="button"
            onClick={() => setOpenPill((prev) => (prev === 'project' ? null : 'project'))}
            className="flex h-7 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <Folder className="h-3.5 w-3.5 text-[var(--accent-codex)]" />
            <span className="max-w-44 truncate">{activeProject.name}</span>
            <ChevronDown className="h-3 w-3 text-[var(--text-tertiary)]" />
          </button>
          {openPill === 'project' ? (
            <div className="absolute top-full left-0 z-[var(--z-popover)] mt-1 w-60 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-md)]">
              {projects.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setOpenPill(null);
                    onSelectProject(p.id);
                  }}
                  className="block w-full truncate rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  {p.name}
                </button>
              ))}
              <button
                type="button"
                onClick={() => {
                  setOpenPill(null);
                  onOpenCreateProject();
                }}
                className="mt-1 flex w-full items-center gap-1.5 rounded-[var(--radius-sm)] border-t border-[var(--border-subtle)] px-2.5 py-1.5 text-left text-[12px] text-[var(--text-link)] hover:bg-[var(--bg-surface-hover)]"
              >
                <Plus className="h-3.5 w-3.5" />
                <span>新建项目</span>
              </button>
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
