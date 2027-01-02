import type { CodexStatus, Provider, ReasoningEffort, SandboxMode } from '@app/contracts';
import { RefreshCw, Trash2, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiClient, type PersonalizationSettings } from '../api/client';
import { slotRegistry } from '../slots/registry';

interface SettingsModalProps {
  open: boolean;
  onClose: () => void;
}

export function SettingsModal({ open, onClose }: SettingsModalProps) {
  const [tab, setTab] = useState<'codex' | 'providers' | 'personalization' | string>('codex');
  const [status, setStatus] = useState<CodexStatus | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [prefs, setPrefs] = useState<PersonalizationSettings>({
    nickname: '',
    tone: 'balanced',
    custom_instructions: '',
    default_sandbox_mode: 'read_only',
    default_reasoning_effort: 'low',
  });
  const [provName, setProvName] = useState('');
  const [provUrl, setProvUrl] = useState('');
  const [provKey, setProvKey] = useState('');
  const [notice, setNotice] = useState('');
  const extraTabs = slotRegistry.getAll('settings-tab');

  const loadAll = async () => {
    try {
      const [s, p, cfg] = await Promise.all([
        apiClient.codexStatus(),
        apiClient.listProviders(),
        apiClient.getSettings(),
      ]);
      setStatus(s);
      setProviders(p);
      setPrefs(cfg);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '加载设置失败');
    }
  };

  useEffect(() => {
    if (open) {
      setNotice('');
      void loadAll();
    }
  }, [open]);

  if (!open) {
    return null;
  }

  const handleAddProvider = async () => {
    if (!provName.trim()) {
      return;
    }
    try {
      await apiClient.createProvider({
        name: provName.trim(),
        provider_type: 'codex_sdk',
        base_url: provUrl.trim(),
        api_key: provKey.trim(),
        models: [],
        is_default: providers.length === 0,
        is_enabled: true,
      });
      setProvName('');
      setProvUrl('');
      setProvKey('');
      setNotice('已保存端点配置');
      setProviders(await apiClient.listProviders());
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '保存失败');
    }
  };

  const handleSavePrefs = async () => {
    try {
      const updated = await apiClient.updateSettings(prefs);
      setPrefs(updated);
      setNotice('个性化设置已保存');
    } catch (error) {
      setNotice(error instanceof Error ? error.message : '保存失败');
    }
  };

  const tabClass = (active: boolean) =>
    `rounded-[var(--radius-xs)] px-2.5 py-1 ${
      active
        ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
    }`;
  const inputClass =
    'w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]';
  const activeExtra = extraTabs.find((item) => item.id === tab);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-[var(--bg-overlay)] p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] shadow-[var(--shadow-lg)]">
        <div className="flex items-center border-b border-[var(--border-subtle)] px-4 py-3">
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">设置</h2>
          <button
            type="button"
            onClick={onClose}
            className="ml-auto text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-[var(--border-subtle)] px-4 py-2 text-xs">
          <button type="button" onClick={() => setTab('codex')} className={tabClass(tab === 'codex')}>
            Codex 状态
          </button>
          <button type="button" onClick={() => setTab('providers')} className={tabClass(tab === 'providers')}>
            自定义端点
          </button>
          <button
            type="button"
            onClick={() => setTab('personalization')}
            className={tabClass(tab === 'personalization')}
          >
            个性化
          </button>
          {extraTabs.map((item) => (
            <button key={item.id} type="button" onClick={() => setTab(item.id)} className={tabClass(tab === item.id)}>
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs text-[var(--text-primary)]">
          {notice ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--status-success)] bg-[var(--diff-add-bg)] px-3 py-2 text-[var(--diff-add-text)]">
              {notice}
            </div>
          ) : null}

          {activeExtra ? (
            activeExtra.render()
          ) : tab === 'codex' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-[var(--text-secondary)]">引擎探测状态（已脱敏，不含邮箱与账号 ID）</span>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>刷新</span>
                </button>
              </div>
              {status ? (
                <div className="grid grid-cols-2 gap-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                  <div>可用状态：{status.available ? '✅ 可用' : '❌ 不可用'}</div>
                  <div>版本：{status.version || '-'}</div>
                  <div>认证状态：{status.authenticated ? '已认证' : '未认证'}</div>
                  <div>账号类型：{status.account_type}</div>
                  {status.error ? (
                    <div className="col-span-2 text-[var(--status-danger)]">错误：{status.error}</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : tab === 'providers' ? (
            <div className="space-y-3">
              <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
                <input value={provName} onChange={(e) => setProvName(e.target.value)} placeholder="名称（如 DeepSeek Custom）" className={inputClass} />
                <input value={provUrl} onChange={(e) => setProvUrl(e.target.value)} placeholder="Base URL（留空使用本机默认 Codex 登录）" className={inputClass} />
                <input value={provKey} onChange={(e) => setProvKey(e.target.value)} placeholder="API Key（推荐 env:VAR_NAME）" className={inputClass} />
                <button
                  type="button"
                  onClick={() => void handleAddProvider()}
                  className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-1.5 font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
                >
                  添加端点
                </button>
              </div>
              <div className="space-y-2">
                {providers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-[var(--text-primary)]">{p.name}</div>
                      <div className="text-[var(--text-tertiary)]">
                        {p.base_url || '默认本机登录'} · Key: {p.api_key || '未设置'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void apiClient.deleteProvider(p.id).then(async () => setProviders(await apiClient.listProviders()))
                      }
                      className="text-[var(--text-tertiary)] hover:text-[var(--status-danger)]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input value={prefs.nickname} onChange={(e) => setPrefs((prev) => ({ ...prev, nickname: e.target.value }))} placeholder="你的昵称" className={inputClass} />
              <div className="grid grid-cols-3 gap-2">
                <select value={prefs.tone} onChange={(e) => setPrefs((prev) => ({ ...prev, tone: e.target.value as PersonalizationSettings['tone'] }))} className={inputClass}>
                  <option value="concise">简洁</option>
                  <option value="balanced">均衡</option>
                  <option value="detailed">详细</option>
                  <option value="friendly">友好</option>
                </select>
                <select value={prefs.default_sandbox_mode} onChange={(e) => setPrefs((prev) => ({ ...prev, default_sandbox_mode: e.target.value as SandboxMode }))} className={inputClass}>
                  <option value="read_only">默认只读沙盒</option>
                  <option value="workspace_write">默认工作区可写</option>
                </select>
                <select value={prefs.default_reasoning_effort} onChange={(e) => setPrefs((prev) => ({ ...prev, default_reasoning_effort: e.target.value as ReasoningEffort }))} className={inputClass}>
                  <option value="low">默认推理: 低</option>
                  <option value="medium">默认推理: 中</option>
                  <option value="high">默认推理: 高</option>
                </select>
              </div>
              <textarea
                value={prefs.custom_instructions}
                onChange={(e) => setPrefs((prev) => ({ ...prev, custom_instructions: e.target.value }))}
                rows={4}
                placeholder="自定义指令（将置于静态上下文层以提升缓存命中率）"
                className={inputClass}
              />
              <button
                type="button"
                onClick={() => void handleSavePrefs()}
                className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-1.5 font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
              >
                保存个性化设置
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
