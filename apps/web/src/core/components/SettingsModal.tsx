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

  const activeExtra = extraTabs.find((item) => item.id === tab);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[85vh] w-full max-w-2xl flex-col overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-950 shadow-2xl">
        <div className="flex items-center border-b border-zinc-800 px-4 py-3">
          <h2 className="text-sm font-semibold text-zinc-100">设置</h2>
          <button type="button" onClick={onClose} className="ml-auto text-zinc-400 hover:text-zinc-100">
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex gap-2 border-b border-zinc-800 px-4 py-2 text-xs">
          <button
            type="button"
            onClick={() => setTab('codex')}
            className={`rounded-md px-2.5 py-1 ${tab === 'codex' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'}`}
          >
            Codex 状态
          </button>
          <button
            type="button"
            onClick={() => setTab('providers')}
            className={`rounded-md px-2.5 py-1 ${tab === 'providers' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'}`}
          >
            自定义端点
          </button>
          <button
            type="button"
            onClick={() => setTab('personalization')}
            className={`rounded-md px-2.5 py-1 ${
              tab === 'personalization' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'
            }`}
          >
            个性化
          </button>
          {extraTabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`rounded-md px-2.5 py-1 ${tab === item.id ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'}`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
          {notice ? (
            <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/10 px-3 py-2 text-emerald-200">
              {notice}
            </div>
          ) : null}

          {activeExtra ? (
            activeExtra.render()
          ) : tab === 'codex' ? (
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-zinc-300">引擎探测状态（已脱敏，不含邮箱与账号 ID）</span>
                <button
                  type="button"
                  onClick={() => void loadAll()}
                  className="flex items-center gap-1 rounded bg-zinc-800 px-2 py-1 text-zinc-200 hover:bg-zinc-700"
                >
                  <RefreshCw className="h-3.5 w-3.5" />
                  <span>刷新</span>
                </button>
              </div>
              {status ? (
                <div className="grid grid-cols-2 gap-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                  <div>可用状态：{status.available ? '✅ 可用' : '❌ 不可用'}</div>
                  <div>版本：{status.version || '-'}</div>
                  <div>认证状态：{status.authenticated ? '已认证' : '未认证'}</div>
                  <div>账号类型：{status.account_type}</div>
                  {status.error ? (
                    <div className="col-span-2 text-rose-300">错误：{status.error}</div>
                  ) : null}
                </div>
              ) : null}
            </div>
          ) : tab === 'providers' ? (
            <div className="space-y-3">
              <div className="space-y-2 rounded-lg border border-zinc-800 bg-zinc-900 p-3">
                <input
                  value={provName}
                  onChange={(e) => setProvName(e.target.value)}
                  placeholder="名称（如 DeepSeek Custom）"
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                />
                <input
                  value={provUrl}
                  onChange={(e) => setProvUrl(e.target.value)}
                  placeholder="Base URL（留空使用本机默认 Codex 登录）"
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                />
                <input
                  value={provKey}
                  onChange={(e) => setProvKey(e.target.value)}
                  placeholder="API Key（推荐 env:VAR_NAME）"
                  className="w-full rounded border border-zinc-700 bg-zinc-950 px-2.5 py-1.5 text-zinc-100"
                />
                <button
                  type="button"
                  onClick={() => void handleAddProvider()}
                  className="rounded bg-zinc-100 px-3 py-1.5 font-medium text-zinc-900 hover:bg-white"
                >
                  添加端点
                </button>
              </div>
              <div className="space-y-2">
                {providers.map((p) => (
                  <div
                    key={p.id}
                    className="flex items-center justify-between rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2"
                  >
                    <div>
                      <div className="font-medium text-zinc-100">{p.name}</div>
                      <div className="text-zinc-500">
                        {p.base_url || '默认本机登录'} · Key: {p.api_key || '未设置'}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() =>
                        void apiClient.deleteProvider(p.id).then(async () => setProviders(await apiClient.listProviders()))
                      }
                      className="text-zinc-500 hover:text-rose-400"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <input
                value={prefs.nickname}
                onChange={(e) => setPrefs((prev) => ({ ...prev, nickname: e.target.value }))}
                placeholder="你的昵称"
                className="w-full rounded border border-zinc-700 bg-zinc-900 px-2.5 py-1.5 text-zinc-100"
              />
              <div className="grid grid-cols-3 gap-2">
                <select
                  value={prefs.tone}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, tone: e.target.value as PersonalizationSettings['tone'] }))
                  }
                  className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
                >
                  <option value="concise">简洁</option>
                  <option value="balanced">均衡</option>
                  <option value="detailed">详细</option>
                  <option value="friendly">友好</option>
                </select>
                <select
                  value={prefs.default_sandbox_mode}
                  onChange={(e) =>
                    setPrefs((prev) => ({ ...prev, default_sandbox_mode: e.target.value as SandboxMode }))
                  }
                  className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
                >
                  <option value="read_only">默认只读沙盒</option>
                  <option value="workspace_write">默认工作区可写</option>
                </select>
                <select
                  value={prefs.default_reasoning_effort}
                  onChange={(e) =>
                    setPrefs((prev) => ({
                      ...prev,
                      default_reasoning_effort: e.target.value as ReasoningEffort,
                    }))
                  }
                  className="rounded border border-zinc-700 bg-zinc-900 px-2 py-1.5 text-zinc-100"
                >
                  <option value="low">默认推理: 低</option>
                  <option value="medium">默认推理: 中</option>
                  <option value="high">默认推理: 高</option>
                </select>
              </div>
              <textarea
                value={prefs.custom_instructions}
                onChange={(e) =>
                  setPrefs((prev) => ({ ...prev, custom_instructions: e.target.value }))
                }
                rows={4}
                placeholder="自定义指令（将置于静态上下文层以提升缓存命中率）"
                className="w-full rounded border border-zinc-700 bg-zinc-900 p-2.5 text-zinc-100"
              />
              <button
                type="button"
                onClick={() => void handleSavePrefs()}
                className="rounded bg-zinc-100 px-3 py-1.5 font-medium text-zinc-900 hover:bg-white"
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
