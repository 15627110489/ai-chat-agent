import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Server,
  Trash2,
  X,
  XCircle,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  CodexStatus,
  Provider,
  ProviderPayload,
  ProviderTestResult,
  ProviderType,
} from '../types';

interface ProviderModalProps {
  isOpen: boolean;
  onClose: () => void;
  providers: Provider[];
  onChanged: () => Promise<void>;
}

interface VendorTemplate {
  label: string;
  name: string;
  provider_type: ProviderType;
  base_url: string;
  api_key_hint: string;
  models: string[];
}

const VENDOR_TEMPLATES: VendorTemplate[] = [
  {
    label: 'Codex SDK',
    name: 'Codex SDK',
    provider_type: 'codex_sdk',
    base_url: '',
    api_key_hint: '',
    models: [],
  },
  {
    label: 'DeepSeek (Codex SDK)',
    name: 'DeepSeek (Codex SDK)',
    provider_type: 'codex_sdk',
    base_url: 'https://api.deepseek.com/v1',
    api_key_hint: 'env:DEEPSEEK_API_KEY',
    models: ['deepseek-v4-pro', 'deepseek-flash', 'deepseek-chat', 'deepseek-reasoner'],
  },
  {
    label: 'OpenAI',
    name: 'OpenAI',
    provider_type: 'openai',
    base_url: 'https://api.openai.com/v1',
    api_key_hint: 'env:OPENAI_API_KEY',
    models: ['gpt-4o', 'gpt-4o-mini', 'o3-mini'],
  },
  {
    label: 'Anthropic',
    name: 'Anthropic Claude',
    provider_type: 'anthropic',
    base_url: '',
    api_key_hint: 'env:ANTHROPIC_API_KEY',
    models: ['claude-3-7-sonnet-latest', 'claude-3-5-haiku-latest'],
  },
  {
    label: 'Gemini',
    name: 'Google Gemini',
    provider_type: 'gemini',
    base_url: '',
    api_key_hint: 'env:GEMINI_API_KEY',
    models: ['gemini-2.5-pro', 'gemini-2.5-flash'],
  },
  {
    label: 'DeepSeek',
    name: 'DeepSeek',
    provider_type: 'openai_compatible',
    base_url: 'https://api.deepseek.com/v1',
    api_key_hint: 'env:DEEPSEEK_API_KEY',
    models: ['deepseek-chat', 'deepseek-reasoner'],
  },
  {
    label: 'Ollama',
    name: 'Local Ollama',
    provider_type: 'ollama',
    base_url: 'http://localhost:11434',
    api_key_hint: '',
    models: ['qwen2.5:7b', 'deepseek-r1:8b'],
  },
  {
    label: '自定义兼容',
    name: '自定义中转 / vLLM',
    provider_type: 'openai_compatible',
    base_url: 'https://your-endpoint.example/v1',
    api_key_hint: '',
    models: ['custom-model'],
  },
];

const EMPTY_FORM: ProviderPayload = {
  name: '',
  provider_type: 'openai_compatible',
  base_url: '',
  api_key: '',
  models: [],
  supports_tools: true,
  is_enabled: true,
};

export const ProviderModal: React.FC<ProviderModalProps> = ({
  isOpen,
  onClose,
  providers,
  onChanged,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [form, setForm] = useState<ProviderPayload>(EMPTY_FORM);
  const [maskedKeyHint, setMaskedKeyHint] = useState<string>('');
  const [modelInput, setModelInput] = useState('');
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [testModel, setTestModel] = useState('');
  const [testResult, setTestResult] = useState<ProviderTestResult | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [codexStatus, setCodexStatus] = useState<CodexStatus | null>(null);
  const [enablingCodex, setEnablingCodex] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setTestResult(null);
    api.getCodexStatus().then(setCodexStatus).catch(() => setCodexStatus(null));
    if (providers.length > 0 && !selectedId) {
      selectProvider(providers[0]);
    }
  }, [isOpen, providers]);

  const handleEnableCodex = async () => {
    setEnablingCodex(true);
    setError(null);
    try {
      const saved = await api.enableCodexProvider();
      await onChanged();
      selectProvider(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setEnablingCodex(false);
    }
  };

  const selectProvider = (p: Provider) => {
    setSelectedId(p.id);
    setForm({
      name: p.name,
      provider_type: p.provider_type,
      base_url: p.base_url,
      api_key: '',
      models: [...p.models],
      supports_tools: p.supports_tools,
      is_enabled: p.is_enabled,
    });
    setMaskedKeyHint(p.api_key || '');
    setTestModel(p.models[0] ?? '');
    setTestResult(null);
    setError(null);
  };

  const startNew = () => {
    setSelectedId(null);
    setForm({ ...EMPTY_FORM, models: [] });
    setMaskedKeyHint('');
    setTestModel('');
    setTestResult(null);
    setError(null);
  };

  const applyTemplate = (tpl: VendorTemplate) => {
    setForm((prev) => ({
      ...prev,
      name: tpl.name,
      provider_type: tpl.provider_type,
      base_url: tpl.base_url,
      api_key: tpl.api_key_hint,
      models: [...tpl.models],
    }));
    setTestModel(tpl.models[0] ?? '');
    setError(null);
  };

  const addModelTag = () => {
    const trimmed = modelInput.trim();
    if (!trimmed) return;
    if (!form.models.includes(trimmed)) {
      const next = [...form.models, trimmed];
      setForm({ ...form, models: next });
      if (!testModel) setTestModel(trimmed);
    }
    setModelInput('');
  };

  const removeModelTag = (model: string) => {
    const next = form.models.filter((m) => m !== model);
    setForm({ ...form, models: next });
    if (testModel === model) setTestModel(next[0] ?? '');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setSaving(true);
    try {
      const payload: ProviderPayload = {
        ...form,
        name: form.name.trim(),
        base_url: form.base_url.trim(),
        api_key: form.api_key?.trim() ?? '',
      };
      const saved = selectedId
        ? await api.updateProvider(selectedId, payload)
        : await api.createProvider(payload);
      await onChanged();
      selectProvider(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确认删除该模型提供商？历史聊天记录仍会保留。')) return;
    setError(null);
    try {
      await api.deleteProvider(id);
      await onChanged();
      if (selectedId === id) startNew();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleFetchModels = async () => {
    if (!selectedId) {
      setError('请先保存提供商配置，再同步远端模型列表。');
      return;
    }
    setSyncing(true);
    setError(null);
    try {
      const res = await api.fetchProviderModels(selectedId);
      const merged = Array.from(new Set([...form.models, ...res.models]));
      setForm((prev) => ({ ...prev, models: merged }));
      if (!testModel && merged.length > 0) setTestModel(merged[0]);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSyncing(false);
    }
  };

  const handleTest = async () => {
    if (!selectedId) {
      setError('请先保存提供商配置，再执行连通性测试。');
      return;
    }
    setTesting(true);
    setTestResult(null);
    setError(null);
    try {
      const res = await api.testProvider(selectedId, testModel || form.models[0]);
      setTestResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setTesting(false);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[82vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Server className="w-5 h-5" />
            <h2 className="text-base font-semibold">模型提供商配置</h2>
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
          <div className="w-60 border-r border-[var(--border-subtle)] p-3 flex flex-col gap-2 overflow-y-auto bg-[var(--bg-sidebar)]">
            <button
              type="button"
              onClick={startNew}
              className="flex items-center justify-center gap-2 w-full py-2 px-3 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold transition"
            >
              <Plus className="w-4 h-4" />
              新增提供商
            </button>

            <div className="mt-1 space-y-1">
              {providers.length === 0 && (
                <p className="text-xs text-[var(--text-muted)] text-center py-6">
                  暂无提供商，点击上方新增
                </p>
              )}
              {providers.map((p) => (
                <div
                  key={p.id}
                  onClick={() => selectProvider(p)}
                  className={`group flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition ${
                    selectedId === p.id
                      ? 'bg-[var(--bg-surface)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span
                        className={`w-2 h-2 rounded-full shrink-0 ${
                          p.is_enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                        }`}
                      />
                      <span className="text-sm truncate">{p.name}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5 pl-4">
                      {p.provider_type} · {p.models.length} 模型
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      handleDelete(p.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded text-[var(--text-muted)] hover:text-rose-400 transition"
                    title="删除"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <form onSubmit={handleSave} className="flex-1 p-6 overflow-y-auto space-y-5">
            <div>
              <label className="block text-xs font-medium text-[var(--text-muted)] mb-2">
                一键厂商模板
              </label>
              <div className="flex flex-wrap gap-2">
                {VENDOR_TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.label}
                    type="button"
                    onClick={() => applyTemplate(tpl)}
                    className="px-3 py-1.5 rounded-full text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)] transition"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {error}
              </div>
            )}

            {form.provider_type === 'codex_sdk' && (
              <div className="p-3.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] flex items-center justify-between gap-3 text-xs">
                <div className="space-y-0.5 min-w-0">
                  <div className="font-medium flex items-center gap-2">
                    <span
                      className={`w-2 h-2 rounded-full ${
                        codexStatus?.available ? 'bg-emerald-400' : 'bg-amber-400'
                      }`}
                    />
                    <span>
                      {codexStatus?.available
                        ? `本机 Codex CLI v${codexStatus.version || '未知'}`
                        : '未检测到本机 Codex CLI'}
                    </span>
                    {codexStatus?.authenticated && (
                      <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px]">
                        已登录（{codexStatus.account_type}
                        {codexStatus.plan_type ? ` · ${codexStatus.plan_type}` : ''}）
                      </span>
                    )}
                  </div>
                  <p className="text-[11px] text-[var(--text-muted)]">
                    直连官方 codex app-server v2 运行时（原生沙箱 / apply_patch / HITL 审批）。Base URL 留空走本机 codex login；填写 DeepSeek 等 Responses API 地址与 Key 即可用该模型驱动 Codex SDK。
                  </p>
                </div>
                {codexStatus?.available && (
                  <button
                    type="button"
                    onClick={handleEnableCodex}
                    disabled={enablingCodex}
                    className="shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium disabled:opacity-50"
                  >
                    {enablingCodex && <Loader2 className="w-3 h-3 animate-spin" />}
                    一键接入本机 Codex SDK
                  </button>
                )}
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
                  placeholder="例如：DeepSeek / OpenAI"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                  提供商类型 *
                </label>
                <select
                  value={form.provider_type}
                  onChange={(e) =>
                    setForm({ ...form, provider_type: e.target.value as ProviderType })
                  }
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                >
                  <option value="openai_compatible">openai_compatible（兼容/DeepSeek/vLLM）</option>
                  <option value="codex_sdk">codex_sdk（官方 Codex SDK / App-Server）</option>
                  <option value="openai">openai（OpenAI 官方）</option>
                  <option value="anthropic">anthropic（Claude 官方）</option>
                  <option value="gemini">gemini（Google Gemini）</option>
                  <option value="ollama">ollama（本地 Ollama）</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                Base URL（可选；Ollama 默认 http://localhost:11434）
              </label>
              <input
                type="text"
                value={form.base_url}
                onChange={(e) => setForm({ ...form, base_url: e.target.value })}
                placeholder="https://api.deepseek.com/v1"
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
              />
            </div>

            <div>
              <label className="block text-xs font-medium text-[var(--text-secondary)] mb-1.5">
                API Key（支持 <code>env:环境变量名</code>；留空则保留原 Key）
              </label>
              <input
                type="password"
                value={form.api_key ?? ''}
                onChange={(e) => setForm({ ...form, api_key: e.target.value })}
                placeholder={
                  selectedId && maskedKeyHint
                    ? `当前已保存：${maskedKeyHint}（留空保持不变）`
                    : 'sk-... 或 env:OPENAI_API_KEY'
                }
                className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
              />
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label className="text-xs font-medium text-[var(--text-secondary)]">
                  可用模型列表
                </label>
                {selectedId && (
                  <button
                    type="button"
                    onClick={handleFetchModels}
                    disabled={syncing}
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
                    自动拉取远端模型
                  </button>
                )}
              </div>
              <div className="flex gap-2 mb-2.5">
                <input
                  type="text"
                  value={modelInput}
                  onChange={(e) => setModelInput(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      addModelTag();
                    }
                  }}
                  placeholder="输入模型 ID 后回车添加，例如 deepseek-reasoner"
                  className="flex-1 px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                />
                <button
                  type="button"
                  onClick={addModelTag}
                  className="px-4 py-2 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium"
                >
                  添加
                </button>
              </div>
              <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto">
                {form.models.map((m) => (
                  <span
                    key={m}
                    className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface)] text-xs"
                  >
                    {m}
                    <button
                      type="button"
                      onClick={() => removeModelTag(m)}
                      className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                ))}
                {form.models.length === 0 && (
                  <span className="text-xs text-[var(--text-muted)]">请至少添加一个模型 ID</span>
                )}
              </div>
            </div>

            <div className="flex items-center gap-6 pt-1">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.is_enabled}
                  onChange={(e) => setForm({ ...form, is_enabled: e.target.checked })}
                />
                启用该提供商
              </label>
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.supports_tools}
                  onChange={(e) => setForm({ ...form, supports_tools: e.target.checked })}
                />
                支持工具调用（Function Calling）
              </label>
            </div>

            {selectedId && (
              <div className="p-4 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] space-y-3">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-xs text-[var(--text-muted)] shrink-0">测试模型：</span>
                    <select
                      value={testModel}
                      onChange={(e) => setTestModel(e.target.value)}
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                    >
                      {form.models.map((m) => (
                        <option key={m} value={m}>
                          {m}
                        </option>
                      ))}
                    </select>
                  </div>
                  <button
                    type="button"
                    disabled={testing || form.models.length === 0}
                    onClick={handleTest}
                    className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-50 text-xs font-medium transition"
                  >
                    {testing ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Zap className="w-3.5 h-3.5" />
                    )}
                    测试连接
                  </button>
                </div>

                {testResult && (
                  <div
                    className={`flex items-start gap-2 text-xs p-2.5 rounded-xl ${
                      testResult.ok
                        ? 'bg-emerald-500/10 text-emerald-400 border border-emerald-500/25'
                        : 'bg-rose-500/10 text-rose-400 border border-rose-500/25'
                    }`}
                  >
                    {testResult.ok ? (
                      <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
                    ) : (
                      <XCircle className="w-4 h-4 shrink-0 mt-0.5" />
                    )}
                    <div className="break-all">
                      {testResult.ok
                        ? `连接成功（${testResult.model}），耗时 ${testResult.latency_ms} ms`
                        : `连接失败（${testResult.latency_ms} ms）：${testResult.error}`}
                    </div>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-2.5 pt-3 border-t border-[var(--border-subtle)]">
              <button
                type="button"
                onClick={onClose}
                className="px-4 py-2 rounded-full text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] transition"
              >
                关闭
              </button>
              <button
                type="submit"
                disabled={saving}
                className="inline-flex items-center gap-2 px-5 py-2 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-50 text-xs font-semibold transition"
              >
                {saving && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                {selectedId ? '保存修改' : '创建提供商'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
