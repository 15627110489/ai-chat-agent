import React, { useEffect, useState } from 'react';
import { Clock, ExternalLink, Loader2, Play, Plus, Trash2, X } from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type { Automation } from '../types';

interface AutomationsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onOpenSession: (sessionId: string) => void;
}

export const AutomationsModal: React.FC<AutomationsModalProps> = ({
  isOpen,
  onClose,
  onOpenSession,
}) => {
  const { projects, providers, refreshSessions } = useAppStore();
  const [items, setItems] = useState<Automation[]>([]);
  const [name, setName] = useState('');
  const [prompt, setPrompt] = useState('');
  const [projectId, setProjectId] = useState('');
  const [intervalMinutes, setIntervalMinutes] = useState(60);
  const [runningId, setRunningId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = async () => {
    const data = await api.listAutomations().catch(() => []);
    setItems(data);
  };

  useEffect(() => {
    if (isOpen) load();
  }, [isOpen]);

  if (!isOpen) return null;

  const defaultProv = providers.find((p) => p.is_enabled && p.models.length > 0);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !prompt.trim()) return;
    setSaving(true);
    try {
      await api.createAutomation({
        name: name.trim(),
        prompt: prompt.trim(),
        project_id: projectId || null,
        provider_id: defaultProv?.id || null,
        model: defaultProv?.models[0] || null,
        interval_minutes: intervalMinutes,
        enabled: true,
      });
      setName('');
      setPrompt('');
      await load();
    } finally {
      setSaving(false);
    }
  };

  const handleRunNow = async (id: string) => {
    setRunningId(id);
    try {
      const res = await api.runAutomationNow(id);
      await Promise.all([load(), refreshSessions()]);
      if (res.session_id) {
        onOpenSession(res.session_id);
        onClose();
      }
    } finally {
      setRunningId(null);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl max-h-[82vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Clock className="w-5 h-5" />
            <div>
              <h2 className="text-base font-semibold">Automations（后台定时任务）</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                按周期在后台自动执行 Agent 巡检与调研，结果自动保存为 [Auto] 对话记录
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

        <form onSubmit={handleCreate} className="p-4 border-b border-[var(--border-subtle)] space-y-2.5">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="任务名称（如 每日代码巡检）"
              className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            />
            <select
              value={projectId}
              onChange={(e) => setProjectId(e.target.value)}
              className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            >
              <option value="">不绑定项目（全局）</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  项目：{p.name}
                </option>
              ))}
            </select>
            <select
              value={intervalMinutes}
              onChange={(e) => setIntervalMinutes(Number(e.target.value))}
              className="px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            >
              <option value={15}>每 15 分钟</option>
              <option value={60}>每 1 小时</option>
              <option value={360}>每 6 小时</option>
              <option value={1440}>每天一次</option>
            </select>
          </div>
          <div className="flex gap-2">
            <input
              type="text"
              required
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              placeholder="输入要定期执行的 Agent 指令（如：检查当前 Git 状态并总结未提交改动风险）..."
              className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            />
            <button
              type="submit"
              disabled={saving || !name.trim() || !prompt.trim()}
              className="inline-flex items-center gap-1 px-4 py-2 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-40 text-xs font-semibold"
            >
              <Plus className="w-3.5 h-3.5" />
              新建
            </button>
          </div>
        </form>

        <div className="flex-1 overflow-y-auto p-4 space-y-2">
          {items.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)] text-center py-10">
              暂未创建任何定时自动化任务
            </p>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="flex items-start justify-between gap-3 p-3.5 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-subtle)]"
              >
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex items-center gap-2 flex-wrap">
                    <span className="text-sm font-medium">{item.name}</span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-main)] text-[var(--text-secondary)]">
                      每 {item.interval_minutes} 分钟
                    </span>
                    <span className="text-[10px] px-2 py-0.5 rounded-full bg-[var(--bg-main)] text-[var(--text-muted)]">
                      {item.last_status}
                    </span>
                  </div>
                  <p className="text-xs text-[var(--text-secondary)] line-clamp-2">{item.prompt}</p>
                  {item.last_session_id && (
                    <button
                      type="button"
                      onClick={() => {
                        onOpenSession(item.last_session_id!);
                        onClose();
                      }}
                      className="inline-flex items-center gap-1 text-[11px] text-[#2563eb] hover:underline"
                    >
                      <ExternalLink className="w-3 h-3" />
                      查看上次执行结果
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={runningId === item.id}
                    onClick={() => handleRunNow(item.id)}
                    className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-main)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium"
                    title="立即运行"
                  >
                    {runningId === item.id ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Play className="w-3.5 h-3.5" />
                    )}
                    运行
                  </button>
                  <input
                    type="checkbox"
                    checked={item.enabled}
                    onChange={async () => {
                      await api.updateAutomation(item.id, { enabled: !item.enabled });
                      await load();
                    }}
                    className="accent-emerald-500 cursor-pointer"
                    title="启用/停用"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      await api.deleteAutomation(item.id);
                      await load();
                    }}
                    className="p-1 text-[var(--text-muted)] hover:text-rose-400"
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
