import React, { useState } from 'react';
import { Brain, FolderKanban, Globe, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type { Memory } from '../types';

interface MemoryModalProps {
  isOpen: boolean;
  onClose: () => void;
  memories: Memory[];
  onChanged: () => Promise<void>;
}

export const MemoryModal: React.FC<MemoryModalProps> = ({
  isOpen,
  onClose,
  memories,
  onChanged,
}) => {
  const { projects, activeSession } = useAppStore();
  const [content, setContent] = useState('');
  const [category, setCategory] = useState('preference');
  const [targetProjectId, setTargetProjectId] = useState<string>(activeSession?.project_id || '');
  const [filterScope, setFilterScope] = useState<'all' | 'global' | 'project'>('all');
  const [adding, setAdding] = useState(false);

  if (!isOpen) return null;

  const projectMap = Object.fromEntries(projects.map((p) => [p.id, p.name]));

  const filtered = memories.filter((m) => {
    if (filterScope === 'global') return !m.project_id;
    if (filterScope === 'project') {
      if (targetProjectId) return m.project_id === targetProjectId;
      return Boolean(m.project_id);
    }
    return true;
  });

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!content.trim()) return;
    setAdding(true);
    try {
      await api.createMemory({
        content: content.trim(),
        category,
        project_id: targetProjectId || null,
      });
      setContent('');
      await onChanged();
    } finally {
      setAdding(false);
    }
  };

  const handleToggle = async (m: Memory) => {
    await api.updateMemory(m.id, { is_enabled: !m.is_enabled });
    await onChanged();
  };

  const handleDelete = async (id: string) => {
    await api.deleteMemory(id);
    await onChanged();
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[82vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Brain className="w-5 h-5" />
            <div>
              <h2 className="text-base font-semibold">长期记忆（全局 & 项目隔离）</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                支持跨会话全局记忆与按项目隔离的独立记忆，避免不同工程上下文串味
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleAdd} className="p-4 border-b border-[var(--border-subtle)] space-y-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <select
              value={targetProjectId}
              onChange={(e) => setTargetProjectId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            >
              <option value="">作用域：全局记忆</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  项目：{p.name}
                </option>
              ))}
            </select>
            <select
              value={category}
              onChange={(e) => setCategory(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            >
              <option value="preference">偏好</option>
              <option value="profile">个人背景</option>
              <option value="project">项目规范</option>
              <option value="architecture">架构决策</option>
              <option value="general">通用</option>
            </select>
            <div className="ml-auto flex items-center gap-1 text-[11px] bg-[var(--bg-surface)] p-0.5 rounded-lg">
              {(['all', 'global', 'project'] as const).map((sc) => (
                <button
                  key={sc}
                  type="button"
                  onClick={() => setFilterScope(sc)}
                  className={`px-2 py-1 rounded-md transition ${
                    filterScope === sc
                      ? 'bg-[var(--bg-main)] text-[var(--text-primary)] shadow-sm font-medium'
                      : 'text-[var(--text-muted)]'
                  }`}
                >
                  {sc === 'all' ? '全部' : sc === 'global' ? '全局' : '项目'}
                </button>
              ))}
            </div>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              value={content}
              onChange={(e) => setContent(e.target.value)}
              placeholder="例如：本项目后端统一使用 pytest 验证，改动后必须运行 npm run build..."
              className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
            />
            <button
              type="submit"
              disabled={adding || !content.trim()}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-40 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              记住
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {filtered.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] text-center py-10">
              当前筛选下还没有长期记忆
            </p>
          ) : (
            filtered.map((m) => (
              <div
                key={m.id}
                className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1 text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-main)] text-[var(--text-secondary)]">
                      {m.project_id ? (
                        <>
                          <FolderKanban className="w-3 h-3 text-sky-500" />
                          {projectMap[m.project_id] || '项目记忆'}
                        </>
                      ) : (
                        <>
                          <Globe className="w-3 h-3 text-emerald-500" />
                          全局
                        </>
                      )}
                    </span>
                    <span className="text-[10px] uppercase px-2 py-0.5 rounded-full bg-[var(--bg-main)] text-[var(--text-secondary)]">
                      {m.category}
                    </span>
                    <span className="text-[11px] text-[var(--text-muted)]">
                      {m.is_enabled ? '生效中' : '已停用'}
                    </span>
                  </div>
                  <p className={`text-sm leading-6 ${m.is_enabled ? '' : 'opacity-50 line-through'}`}>
                    {m.content}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  <input
                    type="checkbox"
                    checked={m.is_enabled}
                    onChange={() => handleToggle(m)}
                    className="accent-emerald-500 cursor-pointer"
                    title="启用/停用"
                  />
                  <button
                    type="button"
                    onClick={() => handleDelete(m.id)}
                    className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-rose-400"
                    title="删除"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
