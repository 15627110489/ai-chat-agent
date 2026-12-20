import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowUp,
  BookOpen,
  Check,
  Code2,
  FileText,
  FolderKanban,
  FolderOpen,
  GitBranch,
  Loader2,
  MessageSquare,
  PanelLeftOpen,
  Pencil,
  Plus,
  Sparkles,
  Terminal,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type {
  Attachment,
  Project,
  ProjectContextInfo,
  ProjectGitSummary,
  SessionSummary,
} from '../types';
import { ModelSelector } from './ModelSelector';

interface ProjectWorkspaceProps {
  project: Project;
  projectSessions: SessionSummary[];
  onStartChatInProject: (projectId: string, prompt: string) => void;
  onSelectSession: (sessionId: string) => void;
  onDeleteSession: (sessionId: string) => Promise<void>;
  onSelectModel: (providerId: string, model: string) => void;
  onProjectUpdated: () => Promise<void>;
  onProjectDeleted: (projectId: string) => Promise<void>;
  onOpenTerminal?: () => void;
}

export const ProjectWorkspace: React.FC<ProjectWorkspaceProps> = ({
  project,
  projectSessions,
  onStartChatInProject,
  onSelectSession,
  onDeleteSession,
  onSelectModel,
  onProjectUpdated,
  onProjectDeleted,
  onOpenTerminal,
}) => {
  const { sidebarOpen, setSidebarOpen, providers, activeSession, setActiveModal } = useAppStore();

  const [prompt, setPrompt] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);

  const [editingPrompt, setEditingPrompt] = useState(false);
  const [instructionsDraft, setInstructionsDraft] = useState(project.system_prompt);
  const [savingInstructions, setSavingInstructions] = useState(false);

  const [editingName, setEditingName] = useState(false);
  const [nameDraft, setNameDraft] = useState(project.name);
  const [ctxInfo, setCtxInfo] = useState<ProjectContextInfo | null>(null);
  const [gitInfo, setGitInfo] = useState<ProjectGitSummary | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setInstructionsDraft(project.system_prompt);
    setNameDraft(project.name);
    setEditingPrompt(false);
    setEditingName(false);
    api.listAttachments({ project_id: project.id }).then(setFiles).catch(() => setFiles([]));
    api.getProjectContext(project.id).then(setCtxInfo).catch(() => setCtxInfo(null));
    api.getProjectGit(project.id).then(setGitInfo).catch(() => setGitInfo(null));
  }, [project.id, project.name, project.system_prompt, project.workspace_path]);

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(e.target.files)) {
        await api.uploadAttachment(f, { project_id: project.id });
      }
      const list = await api.listAttachments({ project_id: project.id });
      setFiles(list);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteFile = async (attId: string) => {
    await api.deleteAttachment(attId);
    setFiles((prev) => prev.filter((f) => f.id !== attId));
  };

  const handleSaveInstructions = async () => {
    setSavingInstructions(true);
    try {
      await api.updateProject(project.id, { system_prompt: instructionsDraft });
      await onProjectUpdated();
      setEditingPrompt(false);
    } finally {
      setSavingInstructions(false);
    }
  };

  const handleSaveName = async () => {
    const trimmed = nameDraft.trim();
    setEditingName(false);
    if (!trimmed || trimmed === project.name) return;
    await api.updateProject(project.id, { name: trimmed });
    await onProjectUpdated();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = prompt.trim();
    if (!trimmed) return;
    setPrompt('');
    onStartChatInProject(project.id, trimmed);
  };

  const defaultProvider = providers.find((p) => p.is_enabled && p.models.length > 0);
  const currentProviderId = activeSession?.provider_id || defaultProvider?.id || null;
  const currentModel = activeSession?.model || defaultProvider?.models[0] || null;

  return (
    <main className="flex-1 flex flex-col min-w-0 h-full bg-[var(--bg-main)] overflow-y-auto">
      {/* Top Bar */}
      <header className="h-14 shrink-0 px-3 sm:px-4 flex items-center justify-between">
        <div className="flex items-center gap-1">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-2 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
            >
              <PanelLeftOpen className="w-5 h-5" />
            </button>
          )}
          <ModelSelector
            providers={providers}
            providerId={currentProviderId}
            model={currentModel}
            onChange={onSelectModel}
            onOpenProviders={() => setActiveModal('providers')}
          />
        </div>

        <button
          type="button"
          onClick={async () => {
            if (window.confirm(`确认删除项目「${project.name}」？`)) {
              await onProjectDeleted(project.id);
            }
          }}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs text-[var(--text-muted)] hover:text-rose-400 hover:bg-rose-500/10 transition"
        >
          <Trash2 className="w-3.5 h-3.5" />
          删除项目
        </button>
      </header>

      {/* Centered ChatGPT Project Home */}
      <div className="w-full max-w-[768px] mx-auto px-5 pt-8 pb-16 space-y-7">
        {/* Project Header with Official ChatGPT Folder Color Picker */}
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 flex-1 min-w-0">
            <div className="w-10 h-10 rounded-2xl bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
              <FolderKanban
                className={`w-5 h-5 ${
                  project.color === 'blue'
                    ? 'text-blue-500'
                    : project.color === 'green'
                      ? 'text-emerald-500'
                      : project.color === 'purple'
                        ? 'text-purple-500'
                        : project.color === 'orange'
                          ? 'text-orange-500'
                          : project.color === 'rose'
                            ? 'text-rose-500'
                            : project.color === 'amber'
                              ? 'text-amber-500'
                              : ''
                }`}
              />
            </div>
            {editingName ? (
              <div className="flex items-center gap-2 flex-1">
                <input
                  autoFocus
                  value={nameDraft}
                  onChange={(e) => setNameDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleSaveName();
                    if (e.key === 'Escape') setEditingName(false);
                  }}
                  className="text-2xl font-semibold bg-[var(--bg-surface)] px-3 py-1 rounded-xl focus:outline-none flex-1"
                />
                <button
                  type="button"
                  onClick={handleSaveName}
                  className="p-2 rounded-xl bg-[var(--accent-bg)] text-[var(--accent-fg)]"
                >
                  <Check className="w-4 h-4" />
                </button>
              </div>
            ) : (
              <div className="flex items-center gap-2 group">
                <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight">
                  {project.name}
                </h1>
                <button
                  type="button"
                  onClick={() => setEditingName(true)}
                  className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
                  title="重命名项目"
                >
                  <Pencil className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-1.5">
            {[
              { k: 'default', cls: 'bg-zinc-500' },
              { k: 'blue', cls: 'bg-blue-500' },
              { k: 'green', cls: 'bg-emerald-500' },
              { k: 'purple', cls: 'bg-purple-500' },
              { k: 'orange', cls: 'bg-orange-500' },
              { k: 'rose', cls: 'bg-rose-500' },
              { k: 'amber', cls: 'bg-amber-500' },
            ].map((c) => (
              <button
                key={c.k}
                type="button"
                onClick={async () => {
                  await api.updateProject(project.id, { color: c.k });
                  await onProjectUpdated();
                }}
                className={`w-4 h-4 rounded-full ${c.cls} transition-transform ${
                  (project.color || 'default') === c.k
                    ? 'ring-2 ring-offset-2 ring-[var(--text-primary)] scale-110'
                    : 'opacity-55 hover:opacity-100'
                }`}
                title={`项目文件夹颜色：${c.k}`}
              />
            ))}
          </div>
        </div>

        {/* Codex Workspace Binding Bar: path + AGENTS.md/Skills/Git badges + Open-In actions */}
        {project.workspace_path && (
          <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-xs">
            <div className="flex items-center gap-2 flex-wrap min-w-0">
              <span className="font-mono text-[11px] text-[var(--text-secondary)] truncate max-w-[260px]">
                {project.workspace_path}
              </span>
              {gitInfo?.is_git_repo && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[11px]">
                  <GitBranch className="w-3 h-3 text-emerald-600" />
                  {gitInfo.branch}
                  {(gitInfo.total_changes || 0) > 0 && ` (${gitInfo.total_changes})`}
                </span>
              )}
              {(ctxInfo?.instructions?.length || 0) > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[11px]">
                  <BookOpen className="w-3 h-3 text-sky-600" />
                  {ctxInfo!.instructions.map((i) => i.name).join(', ')}
                </span>
              )}
              {(ctxInfo?.skills?.length || 0) > 0 && (
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] text-[11px]">
                  <Sparkles className="w-3 h-3 text-amber-600" />
                  {ctxInfo!.skills.length} Skills
                </span>
              )}
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => api.openProjectIn(project.id, 'vscode').catch(() => {})}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]"
              >
                <Code2 className="w-3.5 h-3.5" />
                VS Code
              </button>
              <button
                type="button"
                onClick={() => api.openProjectIn(project.id, 'explorer').catch(() => {})}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]"
              >
                <FolderOpen className="w-3.5 h-3.5" />
                目录
              </button>
              {onOpenTerminal && (
                <button
                  type="button"
                  onClick={onOpenTerminal}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px]"
                >
                  <Terminal className="w-3.5 h-3.5" />
                  终端
                </button>
              )}
            </div>
          </div>
        )}

        {/* Dedicated Codex White Bordered Composer */}
        <form
          onSubmit={handleSubmit}
          className="w-full bg-[var(--bg-main)] border border-[var(--border-strong)] focus-within:border-zinc-400 rounded-2xl px-3.5 pt-2.5 pb-2 shadow-[0_2px_10px_rgba(0,0,0,0.03)] transition"
        >
          <textarea
            rows={2}
            value={prompt}
            onChange={(e) => setPrompt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSubmit(e);
              }
            }}
            placeholder={`Work with Codex in ${project.name}...`}
            className="w-full bg-transparent px-1 py-0.5 text-[13.5px] leading-6 placeholder-[var(--text-muted)] focus:outline-none resize-none"
          />
          <div className="flex items-center justify-between pt-1.5">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
                title="上传项目文件"
              >
                <Plus className="w-4 h-4" />
              </button>
              <span className="text-[11.5px] text-[var(--text-muted)] px-1.5">
                {project.workspace_path ? 'Workspace bound · AGENTS.md active' : 'Project chat'}
              </span>
            </div>
            <button
              type="submit"
              disabled={!prompt.trim()}
              className="w-7 h-7 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-25 flex items-center justify-center transition"
            >
              <ArrowUp className="w-3.5 h-3.5 stroke-[2.25]" />
            </button>
          </div>
        </form>

        {/* Two Side-by-Side ChatGPT Project Cards: Files (RAG) & Instructions */}
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
          {/* Card 1: Project Files (RAG) */}
          <div className="p-4 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">添加文件</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  {files.length > 0
                    ? `已挂载 ${files.length} 份项目知识库文档（对话自动 RAG 检索）`
                    : '上传 PDF / Word / Excel / 代码供本项目所有对话引用'}
                </div>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                className="hidden"
                onChange={handleUpload}
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                disabled={uploading}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium shrink-0 transition"
              >
                {uploading ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Upload className="w-3.5 h-3.5" />}
                上传
              </button>
            </div>

            {files.length > 0 && (
              <div className="space-y-1 max-h-36 overflow-y-auto pt-1">
                {files.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface)] text-xs"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">{f.filename}</span>
                    </span>
                    <button
                      type="button"
                      onClick={() => handleDeleteFile(f.id)}
                      className="text-[var(--text-muted)] hover:text-rose-400 shrink-0"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Card 2: Project Instructions */}
          <div className="p-4 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] flex flex-col justify-between gap-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <div className="text-sm font-semibold">添加指令</div>
                <div className="text-xs text-[var(--text-muted)] mt-0.5">
                  定制本项目内所有对话的专属行为规则与角色背景
                </div>
              </div>
              {!editingPrompt && (
                <button
                  type="button"
                  onClick={() => setEditingPrompt(true)}
                  className="px-3 py-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium shrink-0 transition"
                >
                  {project.system_prompt ? '编辑' : '添加'}
                </button>
              )}
            </div>

            {editingPrompt ? (
              <div className="space-y-2">
                <textarea
                  rows={4}
                  autoFocus
                  value={instructionsDraft}
                  onChange={(e) => setInstructionsDraft(e.target.value)}
                  placeholder="例如：本项目使用 FastAPI + React，回答请直接给出符合规范的完整代码..."
                  className="w-full p-2.5 rounded-xl bg-[var(--bg-main)] border border-[var(--border-strong)] text-xs focus:outline-none resize-y"
                />
                <div className="flex justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      setEditingPrompt(false);
                      setInstructionsDraft(project.system_prompt);
                    }}
                    className="px-3 py-1 rounded-full text-xs text-[var(--text-muted)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    disabled={savingInstructions}
                    onClick={handleSaveInstructions}
                    className="px-3.5 py-1 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold"
                  >
                    保存
                  </button>
                </div>
              </div>
            ) : (
              project.system_prompt && (
                <p className="text-xs text-[var(--text-secondary)] line-clamp-3 leading-5 bg-[var(--bg-surface)] px-3 py-2 rounded-xl">
                  {project.system_prompt}
                </p>
              )
            )}
          </div>
        </div>

        {/* Chats in this project */}
        <div className="space-y-2 pt-2">
          <div className="text-xs font-medium text-[var(--text-muted)] px-1">
            此项目中的聊天 ({projectSessions.length})
          </div>
          {projectSessions.length === 0 ? (
            <div className="py-10 text-center text-xs text-[var(--text-muted)] rounded-2xl border border-dashed border-[var(--border-subtle)]">
              该项目下还没有对话，直接在上方输入框开始第一条对话吧
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)] rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] overflow-hidden">
              {projectSessions.map((s) => (
                <div
                  key={s.id}
                  onClick={() => onSelectSession(s.id)}
                  className="group flex items-center justify-between px-4 py-3.5 hover:bg-[var(--bg-surface)] cursor-pointer transition"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <MessageSquare className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                    <div className="min-w-0">
                      <div className="text-sm font-medium truncate">{s.title}</div>
                      <div className="text-[11px] text-[var(--text-muted)]">
                        {s.model || '默认模型'} · {new Date(s.updated_at).toLocaleDateString()}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteSession(s.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400 transition"
                    title="删除对话"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </main>
  );
};
