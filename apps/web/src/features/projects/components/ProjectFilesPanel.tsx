import { ArrowUp, FileText, Folder, RefreshCw } from 'lucide-react';
import { useEffect } from 'react';
import { formatFileSize, getParentSubPath, useProjectsStore } from '../store';

export function ProjectFilesPanel() {
  const {
    projects,
    activeProjectId,
    filesPath,
    files,
    workspacePath,
    loadingFiles,
    error,
    setActiveProjectId,
    loadProjects,
    loadFiles,
    setModalOpen,
  } = useProjectsStore();

  useEffect(() => {
    if (projects.length === 0) {
      void loadProjects();
    }
  }, [loadProjects, projects.length]);

  useEffect(() => {
    if (activeProjectId) {
      void loadFiles(activeProjectId, '');
    }
  }, [activeProjectId, loadFiles]);

  const activeProject = projects.find((p) => p.id === activeProjectId) ?? null;

  return (
    <div data-testid="project-files-panel" className="flex h-full flex-col gap-2 text-xs">
      <div className="flex items-center gap-2">
        <select
          value={activeProjectId ?? ''}
          onChange={(e) => setActiveProjectId(e.target.value || null)}
          aria-label="选择项目"
          className="h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
        >
          <option value="">选择项目工作区…</option>
          {projects.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => (activeProjectId ? void loadFiles(activeProjectId, filesPath) : setModalOpen(true))}
          title={activeProjectId ? '刷新文件列表' : '管理项目'}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
        </button>
      </div>

      {!activeProject ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[var(--text-tertiary)]">
          <p>请选择一个绑定了本地目录的项目。</p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="rounded-[var(--radius-sm)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            打开项目管理
          </button>
        </div>
      ) : !activeProject.workspace_path ? (
        <div className="flex flex-1 flex-col items-center justify-center gap-2 text-center text-[var(--text-tertiary)]">
          <p>当前项目尚未绑定本地工作区目录。</p>
          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="rounded-[var(--radius-sm)] bg-[var(--bg-surface)] px-3 py-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            去绑定目录
          </button>
        </div>
      ) : (
        <>
          <div className="flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] px-2 py-1 font-mono text-[11px] text-[var(--text-secondary)]">
            {filesPath ? (
              <button
                type="button"
                onClick={() => void loadFiles(activeProject.id, getParentSubPath(filesPath))}
                title="返回上级目录"
                className="rounded-[var(--radius-xs)] p-0.5 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
              >
                <ArrowUp className="h-3.5 w-3.5" />
              </button>
            ) : null}
            <span className="truncate">{filesPath ? `/${filesPath}` : workspacePath || '/'}</span>
          </div>

          {error ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--status-danger)] bg-[var(--diff-del-bg)] px-2.5 py-2 text-[var(--diff-del-text)]">
              {error}
            </div>
          ) : loadingFiles ? (
            <div className="py-6 text-center text-[var(--text-tertiary)]">正在读取目录…</div>
          ) : files.length === 0 ? (
            <div className="py-6 text-center text-[var(--text-tertiary)]">当前目录为空</div>
          ) : (
            <div className="flex-1 space-y-0.5 overflow-y-auto">
              {files.map((entry) =>
                entry.is_directory ? (
                  <button
                    key={entry.path}
                    type="button"
                    onClick={() => void loadFiles(activeProject.id, entry.path)}
                    className="flex h-8 w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 text-left text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                  >
                    <Folder className="h-3.5 w-3.5 shrink-0 text-[var(--accent-codex)]" />
                    <span className="truncate">{entry.name}</span>
                  </button>
                ) : (
                  <div
                    key={entry.path}
                    className="flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-2 text-[var(--text-secondary)]"
                  >
                    <FileText className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
                    <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                    <span className="tabular-nums shrink-0 text-[11px] text-[var(--text-tertiary)]">
                      {formatFileSize(entry.size_bytes)}
                    </span>
                  </div>
                ),
              )}
            </div>
          )}
        </>
      )}
    </div>
  );
}
