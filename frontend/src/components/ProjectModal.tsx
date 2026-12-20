import React, { useEffect, useState } from 'react';
import { FileText, FolderKanban, Loader2, Plus, Trash2, Upload, X } from 'lucide-react';
import { api } from '../api/client';
import type { Attachment, Project, ProjectPayload } from '../types';

interface ProjectModalProps {
  isOpen: boolean;
  onClose: () => void;
  projects: Project[];
  onChanged: () => Promise<void>;
}

const EMPTY_PROJECT: ProjectPayload = {
  name: '',
  description: '',
  system_prompt: '',
};

export const ProjectModal: React.FC<ProjectModalProps> = ({
  isOpen,
  onClose,
  projects,
  onChanged,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<ProjectPayload>(EMPTY_PROJECT);
  const [files, setFiles] = useState<Attachment[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    if (projects.length > 0 && !selectedId) {
      selectProject(projects[0]);
    }
  }, [isOpen, projects]);

  const loadFiles = async (projectId: string) => {
    const list = await api.listAttachments({ project_id: projectId });
    setFiles(list);
  };

  const selectProject = (p: Project) => {
    setSelectedId(p.id);
    setForm({ name: p.name, description: p.description, system_prompt: p.system_prompt });
    loadFiles(p.id);
  };

  const startNew = () => {
    setSelectedId(null);
    setForm(EMPTY_PROJECT);
    setFiles([]);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const saved = selectedId
        ? await api.updateProject(selectedId, form)
        : await api.createProject(form);
      await onChanged();
      selectProject(saved);
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确认删除该项目空间？项目内的会话会保留在默认列表中。')) return;
    await api.deleteProject(id);
    await onChanged();
    if (selectedId === id) startNew();
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedId || !e.target.files?.length) return;
    setUploading(true);
    try {
      for (const file of Array.from(e.target.files)) {
        await api.uploadAttachment(file, { project_id: selectedId });
      }
      await loadFiles(selectedId);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDeleteFile = async (attId: string) => {
    if (!selectedId) return;
    await api.deleteAttachment(attId);
    await loadFiles(selectedId);
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[80vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <FolderKanban className="w-5 h-5" />
            <h2 className="text-base font-semibold">项目空间（Projects & 本地知识库 RAG）</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          <div className="w-56 border-r border-[var(--border-subtle)] p-3 flex flex-col gap-2 overflow-y-auto bg-[var(--bg-sidebar)]">
            <button
              type="button"
              onClick={startNew}
              className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              新建项目
            </button>
            <div className="mt-1 space-y-1">
              {projects.map((p) => (
                <div
                  key={p.id}
                  onClick={() => selectProject(p)}
                  className={`group flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition ${
                    selectedId === p.id
                      ? 'bg-[var(--bg-surface)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/50'
                  }`}
                >
                  <span className="text-sm truncate">{p.name}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(p.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 text-[var(--text-muted)] hover:text-rose-400"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSave} className="flex-1 p-6 overflow-y-auto space-y-4">
            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                项目名称 *
              </label>
              <input
                type="text"
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="例如：Q4 产品研发 / 论文写作"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                项目描述
              </label>
              <input
                type="text"
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                placeholder="项目目标与背景简介"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                项目专属指令（自动注入该项目内所有对话）
              </label>
              <textarea
                rows={4}
                value={form.system_prompt}
                onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                placeholder="例如：所有代码必须遵循项目规范，回答尽量引用项目文档..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none resize-y"
              />
            </div>

            {/* Project Knowledge Base (RAG) */}
            {selectedId && (
              <div className="p-4 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-xs font-semibold">项目知识库文档（自动 RAG 检索）</div>
                    <div className="text-[11px] text-[var(--text-muted)]">
                      上传 PDF / Markdown / TXT / CSV / 代码文件，对话时自动检索最相关片段
                    </div>
                  </div>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium cursor-pointer">
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    上传文档
                    <input type="file" multiple className="hidden" onChange={handleFileUpload} />
                  </label>
                </div>

                {files.length === 0 ? (
                  <p className="text-xs text-[var(--text-muted)] py-2">暂无知识库文档</p>
                ) : (
                  <div className="space-y-1.5">
                    {files.map((f) => (
                      <div
                        key={f.id}
                        className="flex items-center justify-between px-3 py-2 rounded-xl bg-[var(--bg-surface)] text-xs"
                      >
                        <span className="flex items-center gap-2 truncate">
                          <FileText className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                          <span className="truncate">{f.filename}</span>
                          <span className="text-[var(--text-muted)]">
                            ({Math.max(1, Math.round(f.size_bytes / 1024))} KB)
                          </span>
                        </span>
                        <button
                          type="button"
                          onClick={() => handleDeleteFile(f.id)}
                          className="text-[var(--text-muted)] hover:text-rose-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
              >
                关闭
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-1.5 px-5 py-2 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {selectedId ? '保存项目' : '创建项目'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
