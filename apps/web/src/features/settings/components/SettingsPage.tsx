import type { CodexStatus, Provider } from '@app/contracts';
import { ArrowLeft, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { apiClient, type PersonalizationSettings } from '../../../core/api/client';
import { slotRegistry } from '../../../core/slots/registry';
import type { ThemeMode } from '../../../core/styles/theme';
import {
  filterSettingsNav,
  SETTINGS_GROUP_ORDER,
  SETTINGS_NAV_ITEMS,
  type SettingsSectionId,
} from '../logic';
import {
  CodexStatusPanel,
  GeneralSettingsPanel,
  PersonalizationPanel,
  ProvidersPanel,
} from './SettingsCorePanels';

interface SettingsPageProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  onBack: () => void;
  onModelsChanged?: () => void;
}

export function SettingsPage({
  theme,
  onToggleTheme,
  onBack,
  onModelsChanged,
}: SettingsPageProps) {
  const [activeSection, setActiveSection] = useState<SettingsSectionId>('general');
  const [query, setQuery] = useState('');
  const [status, setStatus] = useState<CodexStatus | null>(null);
  const [providers, setProviders] = useState<Provider[]>([]);
  const [prefs, setPrefs] = useState<PersonalizationSettings>({
    nickname: '',
    tone: 'balanced',
    custom_instructions: '',
    default_sandbox_mode: 'read_only',
    default_reasoning_effort: 'low',
  });
  const [notice, setNotice] = useState<string | null>(null);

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
    void loadAll();
  }, []);

  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onBack();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onBack]);

  const filteredItems = filterSettingsNav(SETTINGS_NAV_ITEMS, query);
  const currentMeta = SETTINGS_NAV_ITEMS.find((item) => item.id === activeSection) ?? SETTINGS_NAV_ITEMS[0]!;
  const pluginTabs = slotRegistry.getAll('settings-tab');
  const memorySlot = pluginTabs.find((t) => t.id === 'memory');
  const mcpSlot = pluginTabs.find((t) => t.id === 'mcp');

  const handleUpdatePrefs = async (patch: Partial<PersonalizationSettings>) => {
    const updated = await apiClient.updateSettings({ ...prefs, ...patch });
    setPrefs(updated);
    setNotice('设置已保存');
  };

  return (
    <div
      data-testid="settings-page"
      className="flex h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]"
    >
      <aside className="flex h-full w-60 shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3">
        <button
          type="button"
          data-testid="settings-back-btn"
          onClick={onBack}
          className="mb-3 flex h-8 items-center gap-2 rounded-[var(--radius-sm)] px-2 text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <ArrowLeft className="h-4 w-4 text-[var(--text-secondary)]" />
          <span>返回</span>
        </button>

        <div className="relative mb-3">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
          <input
            data-testid="settings-search-input"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="搜索设置…"
            className="h-8 w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] pr-2.5 pl-8 text-[12.5px] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]"
          />
        </div>

        <nav className="flex-1 space-y-4 overflow-y-auto">
          {SETTINGS_GROUP_ORDER.map((group) => {
            const groupItems = filteredItems.filter((item) => item.group === group);
            if (groupItems.length === 0) {
              return null;
            }
            return (
              <div key={group}>
                <div className="mb-1 px-2 text-[11.5px] font-medium text-[var(--text-tertiary)]">
                  {group}
                </div>
                <div className="space-y-0.5">
                  {groupItems.map((item) => (
                    <button
                      key={item.id}
                      type="button"
                      data-testid={`settings-nav-${item.id}`}
                      onClick={() => {
                        setActiveSection(item.id);
                        setNotice(null);
                      }}
                      className={`flex h-8 w-full items-center rounded-[var(--radius-sm)] px-2 text-left text-[13px] transition ${
                        activeSection === item.id
                          ? 'bg-[var(--bg-surface-active)] font-medium text-[var(--text-primary)]'
                          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                      }`}
                    >
                      {item.label}
                    </button>
                  ))}
                </div>
              </div>
            );
          })}
          {filteredItems.length === 0 ? (
            <div className="px-2 py-4 text-[12px] text-[var(--text-tertiary)]">未找到匹配设置项</div>
          ) : null}
        </nav>
      </aside>

      <main className="flex-1 overflow-y-auto bg-[var(--bg-canvas)] px-8 py-8">
        <div className="mx-auto max-w-[680px]">
          <h1 className="mb-1 text-[22px] font-semibold text-[var(--text-primary)]">
            {currentMeta.label}
          </h1>
          <div className="mb-5 text-[12.5px] text-[var(--text-tertiary)]">{currentMeta.group}</div>

          {notice ? (
            <div className="mb-4 rounded-[var(--radius-sm)] border border-[var(--status-success)] bg-[var(--diff-add-bg)] px-3 py-2 text-[12.5px] text-[var(--diff-add-text)]">
              {notice}
            </div>
          ) : null}

          {activeSection === 'general' ? (
            <GeneralSettingsPanel
              theme={theme}
              onToggleTheme={onToggleTheme}
              prefs={prefs}
              onUpdatePrefs={handleUpdatePrefs}
            />
          ) : activeSection === 'personalization' ? (
            <PersonalizationPanel
              prefs={prefs}
              setPrefs={setPrefs}
              onSave={() => handleUpdatePrefs(prefs)}
            />
          ) : activeSection === 'memory' ? (
            memorySlot ? memorySlot.render() : null
          ) : activeSection === 'mcp' ? (
            mcpSlot ? mcpSlot.render() : null
          ) : activeSection === 'codex' ? (
            <CodexStatusPanel status={status} onRefresh={() => void loadAll()} />
          ) : (
            <ProvidersPanel
              providers={providers}
              onChanged={async () => {
                setProviders(await apiClient.listProviders());
                onModelsChanged?.();
              }}
              onNotice={setNotice}
            />
          )}
        </div>
      </main>
    </div>
  );
}
