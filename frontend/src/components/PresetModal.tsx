import React, { useEffect, useState } from 'react';
import { Check, FileText, Loader2, Plus, Sparkles, Trash2, Upload, X } from 'lucide-react';
import { api } from '../api/client';
import type { Attachment, Preset, PresetPayload } from '../types';

interface PresetModalProps {
  isOpen: boolean;
  onClose: () => void;
  presets: Preset[];
  onChanged: () => Promise<void>;
  onApplyPreset?: (preset: Preset) => void;
}

const EMPTY_PRESET: PresetPayload = {
  name: '',
  description: '',
  system_prompt: '',
  default_temperature: 0.7,
  starter_prompts: [],
  enabled_tools: [],
};

const TOOL_OPTIONS = [
  { key: 'web_search', label: '联网搜索' },
  { key: 'code_interpreter', label: 'Python 代码解释器' },
  { key: 'plugins', label: '外部插件 (MCP / OpenAPI / Local)' },
];

export const PresetModal: React.FC<PresetModalProps> = ({
  isOpen,
  onClose,
  presets,
  onChanged,
  onApplyPreset,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<PresetPayload>(EMPTY_PRESET);
  const [startersText, setStartersText] = useState('');
  const [files, setFiles] = useState<Attachment[]>([]);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    if (presets.length > 0 && !selectedId) {
      selectPreset(presets[0]);
    }
  }, [isOpen, presets]);

  const loadFiles = async (presetId: string) => {
    const list = await api.listAttachments({ preset_id: presetId });
    setFiles(list);
  };

  const selectPreset = (p: Preset) => {
    setSelectedId(p.id);
    setForm({
      name: p.name,
      description: p.description,
      system_prompt: p.system_prompt,
      default_temperature: p.default_temperature,
      starter_prompts: p.starter_prompts || [],
      enabled_tools: p.enabled_tools || [],
    });
    setStartersText((p.starter_prompts || []).join('\n'));
    loadFiles(p.id);
    setError(null);
  };

  const startNew = () => {
    setSelectedId(null);
    setForm(EMPTY_PRESET);
    setStartersText('');
    setFiles([]);
    setError(null);
  };

  const toggleTool = (key: string) => {
    const curr = form.enabled_tools || [];
    setForm({
      ...form,
      enabled_tools: curr.includes(key) ? curr.filter((k) => k !== key) : [...curr, key],
    });
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      const payload: PresetPayload = {
        ...form,
        starter_prompts: startersText
          .split('\n')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      const saved = selectedId
        ? await api.updatePreset(selectedId, payload)
        : await api.createPreset(payload);
      await onChanged();
      selectPreset(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!selectedId || !e.target.files?.length) return;
    setUploading(true);
    try {
      for (const f of Array.from(e.target.files)) {
        await api.uploadAttachment(f, { preset_id: selectedId });
      }
      await loadFiles(selectedId);
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确认删除该自定义 GPT 角色？')) return;
    try {
      await api.deletePreset(id);
      await onChanged();
      if (selectedId === id) startNew();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  if (!isOpen) return null;

  const activePreset = presets.find((p) => p.id === selectedId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[82vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Sparkles className="w-5 h-5" />
            <h2 className="text-base font-semibold">自定义 GPTs（角色指令 · 工具集 · 知识库）</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="flex-1 flex min-h-0">
          <div className="w-56 border-r border-[var(--border-subtle)] p-3 flex flex-col gap-2 overflow-y-auto bg-[var(--bg-sidebar)]">
            <button
              type="button"
              onClick={startNew}
              className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              新建 GPT
            </button>

            <div className="mt-1 space-y-1">
              {presets.length === 0 && (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">暂无自定义 GPT</p>
              )}
              {presets.map((p) => (
                <div
                  key={p.id}
                  onClick={() => selectPreset(p)}
                  className={`group flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition ${
                    selectedId === p.id
                      ? 'bg-[var(--bg-surface)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="text-sm truncate">{p.name}</div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate">
                      Temp {p.default_temperature.toFixed(1)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(p.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-muted)] hover:text-rose-400"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSave} className="flex-1 p-6 overflow-y-auto space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  名称 *
                </label>
                <input
                  type="text"
                  required
                  value={form.name}
                  onChange={(e) => setForm({ ...form, name: e.target.value })}
                  placeholder="例如：代码架构师 / 学术润色助手"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  简介
                </label>
                <input
                  type="text"
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  placeholder="一句话描述定位"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                System Prompt（系统指令）*
              </label>
              <textarea
                required
                rows={5}
                value={form.system_prompt}
                onChange={(e) => setForm({ ...form, system_prompt: e.target.value })}
                placeholder="输入角色设定、回复风格、约束规则..."
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                开场白快捷问题（每行一条）
              </label>
              <textarea
                rows={2}
                value={startersText}
                onChange={(e) => setStartersText(e.target.value)}
                placeholder={'帮我 Review 这段架构代码\n列出该方案的潜在风险'}
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none resize-y"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                默认启用的 Agent 能力
              </label>
              <div className="flex flex-wrap gap-3">
                {TOOL_OPTIONS.map((t) => (
                  <label key={t.key} className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                    <input
                      type="checkbox"
                      checked={(form.enabled_tools || []).includes(t.key)}
                      onChange={() => toggleTool(t.key)}
                    />
                    {t.label}
                  </label>
                ))}
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between text-xs text-[var(--text-secondary)] mb-1">
                <span>默认 Temperature</span>
                <span className="font-mono">{form.default_temperature.toFixed(1)}</span>
              </div>
              <input
                type="range"
                min={0}
                max={2}
                step={0.1}
                value={form.default_temperature}
                onChange={(e) =>
                  setForm({ ...form, default_temperature: parseFloat(e.target.value) })
                }
                className="w-full"
              />
            </div>

            {selectedId && (
              <div className="p-3.5 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-xs font-medium">专属知识库文档（RAG）</span>
                  <label className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs cursor-pointer">
                    {uploading ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Upload className="w-3.5 h-3.5" />
                    )}
                    上传文档
                    <input type="file" multiple className="hidden" onChange={handleUpload} />
                  </label>
                </div>
                {files.map((f) => (
                  <div
                    key={f.id}
                    className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)]"
                  >
                    <span className="flex items-center gap-1.5 truncate">
                      <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                      {f.filename}
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        await api.deleteAttachment(f.id);
                        await loadFiles(selectedId);
                      }}
                      className="text-[var(--text-muted)] hover:text-rose-400"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            <div className="flex items-center justify-between pt-3 border-t border-[var(--border-subtle)]">
              <div>
                {activePreset && onApplyPreset && (
                  <button
                    type="button"
                    onClick={() => {
                      onApplyPreset(activePreset);
                      onClose();
                    }}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium transition"
                  >
                    <Check className="w-3.5 h-3.5" />
                    应用到当前会话
                  </button>
                )}
              </div>
              <div className="flex gap-2">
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
                  className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-50 text-xs font-semibold transition"
                >
                  {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                  {selectedId ? '保存修改' : '创建 GPT'}
                </button>
              </div>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
