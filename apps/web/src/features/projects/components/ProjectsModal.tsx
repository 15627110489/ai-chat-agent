import type { Project } from '@app/contracts';
import { FolderPlus, MessageSquarePlus, Trash2, X } from 'lucide-react';
import { useState } from 'react';
import { useProjectsStore } from '../store';

interface ProjectsModalProps {
  onNewProjectSession: (projectId: string) => void;
}

export function ProjectsModal({ onNewProjectSession }: ProjectsModalProps) {
  const {
    modalOpen,
    projects,
    setModalOpen,
    createProject,
    updateProject,
    deleteProject,
  } = useProjectsStore();

  const [editingId, setEditingId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [workspacePath, setWorkspacePath] = useState('');
  const [systemPrompt, setSystemPrompt] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  if (!modalOpen) {
    return null;
  }

  const resetForm = () => {
    setEditingId(null);
    setName('');
    setDescription('');
    setWorkspacePath('');
    setSystemPrompt('');
  };

  const startEdit = (project: Project) => {
    setEditingId(project.id);
    setName(project.name);
    setDescription(project.description);
    setWorkspacePath(project.workspace_path);
    setSystemPrompt(project.system_prompt);
    setNotice(null);
  };

  const handleSubmit = async () => {
    if (!name.trim()) {
      return;
    }
    try {
      if (editingId) {
        await updateProject(editingId, {
          name: name.trim(),
          description: description.trim(),
          workspace_path: workspacePath.trim(),
          system_prompt: systemPrompt,
        });
        setNotice('项目已更新');
      } else {
        await createProject({
          name: name.trim(),
          description: description.trim(),
          workspace_path: workspacePath.trim(),
          system_prompt: systemPrompt,
        });
        setNotice('项目已创建');
      }
      resetForm();
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '操作失败');
    }
  };

  const inputClass =
    'w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]';

  return (
    <div
      data-testid="projects-modal"
      className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] p-4"
    >
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] shadow-[var(--shadow-lg)]">
        <div className="flex items-center border-b border-[var(--border-subtle)] px-4 py-3">
          <FolderPlus className="mr-2 h-4 w-4 text-[var(--accent-codex)]" />
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">项目管理 (Projects)</h2>
          <button
            type="button"
            aria-label="关闭项目管理"
            onClick={() => {
              resetForm();
              setModalOpen(false);
            }}
            className="ml-auto rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {notice ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--status-success)] bg-[var(--diff-add-bg)] px-3 py-2 text-[var(--diff-add-text)]">
              {notice}
            </div>
          ) : null}

          <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
            <div className="font-medium text-[var(--text-primary)]">
              {editingId ? '编辑项目' : '新建项目'}
            </div>
            <input
              data-testid="project-name-input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="项目名称（必填）"
              className={inputClass}
            />
            <input
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="简短说明（可选）"
              className={inputClass}
            />
            <div className="flex items-center gap-2">
              <input
                data-testid="project-workspace-input"
                value={workspacePath}
                onChange={(e) => setWorkspacePath(e.target.value)}
                placeholder="绑定本地工作区目录（可选，如 J:\my-repo）"
                className={inputClass}
              />
              {typeof window !== 'undefined' && window.desktopApi ? (
                <button
                  type="button"
                  onClick={() =>
                    void window.desktopApi?.pickWorkspaceDirectory().then((dir) => {
                      if (dir) setWorkspacePath(dir);
                    })
                  }
                  className="shrink-0 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  选择…
                </button>
              ) : null}
            </div>
            <textarea
              data-testid="project-prompt-input"
              value={systemPrompt}
              onChange={(e) => setSystemPrompt(e.target.value)}
              rows={3}
              placeholder="项目专属上下文指令（仅注入本项目下的对话，跨项目严格隔离）"
              className={inputClass}
            />
            <div className="flex items-center gap-2">
              <button
                type="button"
                data-testid="project-save-btn"
                onClick={() => void handleSubmit()}
                className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-1.5 font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
              >
                {editingId ? '保存修改' : '创建项目'}
              </button>
              {editingId ? (
                <button
                  type="button"
                  onClick={resetForm}
                  className="rounded-[var(--radius-sm)] border border-[var(--border-default)] px-3 py-1.5 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  取消编辑
                </button>
              ) : null}
            </div>
          </div>

          <div className="space-y-2">
            {projects.length === 0 ? (
              <div className="py-4 text-center text-[var(--text-tertiary)]">
                暂无项目，创建后可将对话归类到项目并绑定本地工作区。
              </div>
            ) : (
              projects.map((project) => (
                <div
                  key={project.id}
                  data-testid="project-list-item"
                  className="flex items-start gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2.5"
                >
                  <div className="min-w-0 flex-1">
                    <button
                      type="button"
                      onClick={() => startEdit(project)}
                      className="text-left font-medium text-[var(--text-primary)] hover:underline"
                    >
                      {project.name}
                    </button>
                    {project.description ? (
                      <div className="truncate text-[var(--text-secondary)]">{project.description}</div>
                    ) : null}
                    <div className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                      {project.workspace_path || '未绑定工作区'}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      onNewProjectSession(project.id);
                      setModalOpen(false);
                    }}
                    title="在此项目新建对话"
                    className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                  >
                    <MessageSquarePlus className="h-4 w-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteProject(project.id)}
                    title="删除项目"
                    className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--status-danger)]"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
