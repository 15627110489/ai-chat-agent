import { Activity, Check, Plug, Plus, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { getDesktopAuthHeaders } from '../../../core/api/desktopToken';
import { useMcpStore } from '../store';

export interface McpCatalogTemplate {
  id: string;
  name: string;
  category: 'dev' | 'data' | 'web';
  description: string;
  transport: 'stdio' | 'http';
  command: string;
  args: string[];
  envKeys: string[];
}

type CategoryFilter = 'all' | 'installed' | 'dev' | 'data' | 'web';

const CATEGORY_TABS: ReadonlyArray<{ id: CategoryFilter; label: string }> = [
  { id: 'all', label: '全部' },
  { id: 'installed', label: '已安装' },
  { id: 'dev', label: '开发与代码' },
  { id: 'data', label: '数据与存储' },
  { id: 'web', label: '检索与网页' },
];

export function filterCatalogTemplates(
  templates: ReadonlyArray<McpCatalogTemplate>,
  installedNames: ReadonlySet<string>,
  category: CategoryFilter,
  query: string,
): McpCatalogTemplate[] {
  const q = query.trim().toLowerCase();
  return templates.filter((item) => {
    if (category === 'installed' && !installedNames.has(item.name.toLowerCase())) {
      return false;
    }
    if (category !== 'all' && category !== 'installed' && item.category !== category) {
      return false;
    }
    if (!q) return true;
    return (
      item.name.toLowerCase().includes(q) ||
      item.description.toLowerCase().includes(q)
    );
  });
}

export function PluginsHubView({
  onOpenSettingsMcp,
}: {
  onOpenSettingsMcp: () => void;
}) {
  const { servers, loadServers, createServer, probeServer, probeResults } = useMcpStore();
  const [catalog, setCatalog] = useState<McpCatalogTemplate[]>([]);
  const [category, setCategory] = useState<CategoryFilter>('all');
  const [query, setQuery] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void loadServers();
    void (async () => {
      const headers = await getDesktopAuthHeaders();
      const res = await fetch('/api/mcp/catalog', { headers });
      if (res.ok) {
        setCatalog((await res.json()) as McpCatalogTemplate[]);
      }
    })();
  }, [loadServers]);

  const installedNames = new Set(servers.map((s) => s.name.toLowerCase()));
  const filtered = filterCatalogTemplates(catalog, installedNames, category, query);

  const handleInstall = async (tpl: McpCatalogTemplate) => {
    try {
      await createServer({
        name: tpl.name,
        transport: tpl.transport,
        command: tpl.command,
        args: tpl.args,
        url: '',
        headers: {},
        env: {},
        is_enabled: true,
      });
      setNotice(`已添加 ${tpl.name} 预设配置`);
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '添加失败');
    }
  };

  const handleProbeAll = async () => {
    await Promise.all(servers.map((s) => probeServer(s.id)));
    setNotice(`已完成 ${servers.length} 个已配置服务探活`);
  };

  return (
    <div data-testid="plugins-hub-view" className="flex h-full flex-1 flex-col overflow-y-auto bg-[var(--bg-canvas)] px-8 py-6">
      <div className="mx-auto w-full max-w-4xl">
        <div className="mb-4 flex flex-wrap items-center gap-2">
          <h1 className="mr-auto text-[22px] font-semibold text-[var(--text-primary)]">插件</h1>
          <div className="relative">
            <Search className="pointer-events-none absolute top-1/2 left-2.5 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-tertiary)]" />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索插件…"
              className="h-8 w-52 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-surface)] pr-3 pl-8 text-[12.5px] text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
            />
          </div>
          <button
            type="button"
            onClick={() => void handleProbeAll()}
            className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <Activity className="h-3.5 w-3.5" />
            <span>探活</span>
          </button>
          <button
            type="button"
            onClick={onOpenSettingsMcp}
            className="inline-flex h-8 items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--accent-primary)] px-3 text-[12.5px] font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
          >
            <Plus className="h-3.5 w-3.5" />
            <span>创建 / 管理</span>
          </button>
        </div>

        <div className="mb-5 flex flex-wrap gap-1.5">
          {CATEGORY_TABS.map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setCategory(tab.id)}
              className={`rounded-[var(--radius-pill)] px-3 py-1 text-[12.5px] transition ${
                category === tab.id
                  ? 'bg-[var(--bg-surface-active)] font-medium text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        {notice ? (
          <div className="mb-4 rounded-[var(--radius-sm)] border border-[var(--status-success)] bg-[var(--diff-add-bg)] px-3 py-2 text-[12px] text-[var(--diff-add-text)]">
            {notice}
          </div>
        ) : null}

        <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
          {filtered.map((tpl) => {
            const installed = servers.find((s) => s.name.toLowerCase() === tpl.name.toLowerCase());
            const probe = installed ? probeResults[installed.id] : undefined;
            return (
              <div
                key={tpl.id}
                data-testid="plugin-catalog-card"
                className="flex items-center gap-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 py-3"
              >
                <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--bg-elevated)] text-[var(--accent-codex)] shadow-[var(--shadow-sm)]">
                  <Plug className="h-4 w-4" />
                </div>
                <div className="min-w-0 flex-1">
                  <div className="flex items-center gap-1.5">
                    <span className="font-medium text-[var(--text-primary)]">{tpl.name}</span>
                    {probe ? (
                      <span className={`text-[10.5px] ${probe.ok ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'}`}>
                        {probe.ok ? '在线' : '离线'}
                      </span>
                    ) : null}
                  </div>
                  <div className="truncate text-[12px] text-[var(--text-tertiary)]">{tpl.description}</div>
                </div>
                {installed ? (
                  <span className="inline-flex shrink-0 items-center gap-1 rounded-[var(--radius-pill)] bg-[var(--accent-codex-subtle)] px-2.5 py-1 text-[11.5px] font-medium text-[var(--accent-codex)]">
                    <Check className="h-3 w-3" />
                    <span>已启用</span>
                  </span>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleInstall(tpl)}
                    className="flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                    title={`安装 ${tpl.name}`}
                  >
                    <Plus className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
