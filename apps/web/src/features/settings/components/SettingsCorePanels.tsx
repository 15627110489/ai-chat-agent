import type { CodexStatus, Provider, ReasoningEffort, SandboxMode } from '@app/contracts';
import { Moon, RefreshCw, Sun, Trash2 } from 'lucide-react';
import { useState } from 'react';
import { apiClient, type PersonalizationSettings } from '../../../core/api/client';
import type { ThemeMode } from '../../../core/styles/theme';

const INPUT_CLASS =
  'w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]';

export function GeneralSettingsPanel({
  theme,
  onToggleTheme,
  prefs,
  onUpdatePrefs,
}: {
  theme: ThemeMode;
  onToggleTheme: () => void;
  prefs: PersonalizationSettings;
  onUpdatePrefs: (patch: Partial<PersonalizationSettings>) => Promise<void>;
}) {
  return (
    <div className="divide-y divide-[var(--border-subtle)] text-[13px]">
      <div className="flex items-center justify-between py-4">
        <div>
          <div className="font-medium text-[var(--text-primary)]">外观主题</div>
          <div className="text-[12px] text-[var(--text-tertiary)]">默认浅色桌面风格，支持切换暗色</div>
        </div>
        <button
          type="button"
          onClick={onToggleTheme}
          className="inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          {theme === 'light' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
          <span>{theme === 'light' ? '浅色模式' : '深色模式'}</span>
        </button>
      </div>

      <div className="flex items-center justify-between gap-4 py-4">
        <div>
          <div className="font-medium text-[var(--text-primary)]">默认沙盒权限</div>
          <div className="text-[12px] text-[var(--text-tertiary)]">新建会话时采用的默认执行权限</div>
        </div>
        <select
          value={prefs.default_sandbox_mode}
          onChange={(e) => void onUpdatePrefs({ default_sandbox_mode: e.target.value as SandboxMode })}
          className="rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)] outline-none"
        >
          <option value="read_only">只读沙盒</option>
          <option value="workspace_write">工作区可写</option>
          <option value="danger_full_access">完全访问</option>
        </select>
      </div>

      <div className="flex items-center justify-between gap-4 py-4">
        <div>
          <div className="font-medium text-[var(--text-primary)]">默认推理强度</div>
          <div className="text-[12px] text-[var(--text-tertiary)]">新建会话时默认采用的推理档位</div>
        </div>
        <select
          value={prefs.default_reasoning_effort}
          onChange={(e) => void onUpdatePrefs({ default_reasoning_effort: e.target.value as ReasoningEffort })}
          className="rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-primary)] outline-none"
        >
          <option value="low">低（Instant）</option>
          <option value="medium">中（Medium）</option>
          <option value="high">高（High）</option>
        </select>
      </div>
    </div>
  );
}

export function PersonalizationPanel({
  prefs,
  setPrefs,
  onSave,
}: {
  prefs: PersonalizationSettings;
  setPrefs: (next: PersonalizationSettings) => void;
  onSave: () => Promise<void>;
}) {
  return (
    <div className="space-y-4 text-[13px]">
      <div className="space-y-1.5">
        <label className="font-medium text-[var(--text-primary)]">你的昵称</label>
        <input
          value={prefs.nickname}
          onChange={(e) => setPrefs({ ...prefs, nickname: e.target.value })}
          placeholder="例如：Alex"
          className={INPUT_CLASS}
        />
      </div>
      <div className="space-y-1.5">
        <label className="font-medium text-[var(--text-primary)]">回答风格</label>
        <select
          value={prefs.tone}
          onChange={(e) => setPrefs({ ...prefs, tone: e.target.value as PersonalizationSettings['tone'] })}
          className={INPUT_CLASS}
        >
          <option value="concise">简洁</option>
          <option value="balanced">均衡</option>
          <option value="detailed">详细</option>
          <option value="friendly">友好</option>
        </select>
      </div>
      <div className="space-y-1.5">
        <label className="font-medium text-[var(--text-primary)]">自定义指令</label>
        <textarea
          value={prefs.custom_instructions}
          onChange={(e) => setPrefs({ ...prefs, custom_instructions: e.target.value })}
          rows={5}
          placeholder="静态上下文偏好，将置于提示前缀以提高缓存命中率"
          className={INPUT_CLASS}
        />
      </div>
      <button
        type="button"
        onClick={() => void onSave()}
        className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-4 py-1.5 text-[13px] font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
      >
        保存个性化设置
      </button>
    </div>
  );
}

export function CodexStatusPanel({ status, onRefresh }: { status: CodexStatus | null; onRefresh: () => void }) {
  return (
    <div className="space-y-4 text-[13px]">
      <div className="flex items-center justify-between">
        <span className="text-[12.5px] text-[var(--text-tertiary)]">
          引擎探测状态（已脱敏，不含邮箱与账号 ID）
        </span>
        <button
          type="button"
          onClick={onRefresh}
          className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <RefreshCw className="h-3.5 w-3.5" />
          <span>刷新</span>
        </button>
      </div>
      {status ? (
        <div className="divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
          <div className="flex justify-between py-3"><span className="text-[var(--text-secondary)]">可用状态</span><span>{status.available ? '可用' : '不可用'}</span></div>
          <div className="flex justify-between py-3"><span className="text-[var(--text-secondary)]">CLI 版本</span><span className="font-mono">{status.version || '-'}</span></div>
          <div className="flex justify-between py-3"><span className="text-[var(--text-secondary)]">认证状态</span><span>{status.authenticated ? '已认证' : '未认证'}</span></div>
          <div className="flex justify-between py-3"><span className="text-[var(--text-secondary)]">账号类型</span><span>{status.account_type}</span></div>
          {status.error ? <div className="py-3 text-[var(--status-danger)]">{status.error}</div> : null}
        </div>
      ) : null}
    </div>
  );
}

export function ProvidersPanel({
  providers,
  onChanged,
  onNotice,
}: {
  providers: Provider[];
  onChanged: () => Promise<void>;
  onNotice: (msg: string) => void;
}) {
  const [name, setName] = useState('');
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [modelsText, setModelsText] = useState('');

  const handleAdd = async () => {
    if (!name.trim()) return;
    const models = modelsText.split(/[\s,]+/).map((s) => s.trim()).filter(Boolean);
    await apiClient.createProvider({
      name: name.trim(),
      provider_type: 'codex_sdk',
      base_url: url.trim(),
      api_key: key.trim(),
      models,
      is_default: providers.length === 0,
      is_enabled: true,
    });
    setName('');
    setUrl('');
    setKey('');
    setModelsText('');
    await onChanged();
    onNotice('端点已保存（API Key 已脱敏）');
  };

  return (
    <div className="space-y-4 text-[13px]">
      <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <input value={name} onChange={(e) => setName(e.target.value)} placeholder="名称（如 OpenAI Proxy）" className={INPUT_CLASS} />
        <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="Base URL（留空使用本机 Codex 登录）" className={INPUT_CLASS} />
        <input value={key} onChange={(e) => setKey(e.target.value)} placeholder="API Key（推荐 env:VAR_NAME）" className={INPUT_CLASS} />
        <input value={modelsText} onChange={(e) => setModelsText(e.target.value)} placeholder="模型列表（空格或逗号分隔，如 gpt-5 gpt-5.4）" className={INPUT_CLASS} />
        <button
          type="button"
          onClick={() => void handleAdd()}
          className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3.5 py-1.5 text-[12.5px] font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
        >
          添加端点
        </button>
      </div>
      <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
        {providers.map((p) => (
          <div key={p.id} className="flex items-center justify-between py-3">
            <div className="min-w-0">
              <div className="font-medium text-[var(--text-primary)]">{p.name}</div>
              <div className="truncate text-[12px] text-[var(--text-tertiary)]">
                {p.base_url || '默认本机登录'} · Key: {p.api_key || '未设置'}
                {p.models.length > 0 ? ` · ${p.models.join(', ')}` : ''}
              </div>
            </div>
            <button
              type="button"
              onClick={() => void apiClient.deleteProvider(p.id).then(() => onChanged())}
              className="rounded-[var(--radius-xs)] p-1.5 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--status-danger)]"
            >
              <Trash2 className="h-4 w-4" />
            </button>
          </div>
        ))}
      </div>
    </div>
  );
}
