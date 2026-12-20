import React, { useEffect, useState } from 'react';
import {
  Download,
  Loader2,
  Play,
  Plug,
  Plus,
  RefreshCw,
  ShieldAlert,
  Trash2,
  Wrench,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { Plugin, PluginPayload, PluginType } from '../types';

interface PluginModalProps {
  isOpen: boolean;
  onClose: () => void;
  plugins: Plugin[];
  onChanged: () => Promise<void>;
}

const DEFAULT_OPENAPI_CONFIG = JSON.stringify(
  {
    base_url: 'https://api.example.com',
    auth_header: 'Authorization',
    auth_prefix: 'Bearer ',
    api_key: '',
    schema: {
      openapi: '3.0.0',
      paths: {
        '/items': {
          get: { operationId: 'listItems', summary: 'List items', parameters: [] },
        },
      },
    },
  },
  null,
  2
);

const DEFAULT_MCP_STDIO = JSON.stringify(
  { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '.'], env: {} },
  null,
  2
);

const DEFAULT_MCP_SSE = JSON.stringify({ url: 'http://127.0.0.1:3001/mcp', headers: {} }, null, 2);

const MARKETPLACE_TEMPLATES: {
  name: string;
  plugin_type: PluginType;
  description: string;
  requires_confirmation: boolean;
  config: Record<string, unknown>;
}[] = [
  {
    name: 'Filesystem MCP',
    plugin_type: 'mcp_stdio',
    description: '官方文件系统 MCP Server，支持安全读写与目录检索',
    requires_confirmation: true,
    config: { command: 'npx', args: ['-y', '@modelcontextprotocol/server-filesystem', '.'], env: {} },
  },
  {
    name: 'GitHub MCP',
    plugin_type: 'mcp_stdio',
    description: '管理 GitHub 仓库、PR、Issues 与代码检索（需 GITHUB_PERSONAL_ACCESS_TOKEN）',
    requires_confirmation: true,
    config: {
      command: 'npx',
      args: ['-y', '@modelcontextprotocol/server-github'],
      env: { GITHUB_PERSONAL_ACCESS_TOKEN: '' },
    },
  },
  {
    name: 'Fetch Web MCP',
    plugin_type: 'mcp_stdio',
    description: '将任意网页转换为干净的 Markdown 供 Agent 深度阅读',
    requires_confirmation: false,
    config: { command: 'uvx', args: ['mcp-server-fetch'], env: {} },
  },
  {
    name: 'SQLite MCP',
    plugin_type: 'mcp_stdio',
    description: '直接查询与分析本地 SQLite 数据库表结构与数据',
    requires_confirmation: true,
    config: { command: 'uvx', args: ['mcp-server-sqlite', '--db-path', './backend/data/app.db'], env: {} },
  },
  {
    name: 'Playwright Browser MCP',
    plugin_type: 'mcp_stdio',
    description: '控制浏览器打开网页、点击交互、截图与 DOM 调试',
    requires_confirmation: true,
    config: { command: 'npx', args: ['-y', '@playwright/mcp@latest'], env: {} },
  },
];

export const PluginModal: React.FC<PluginModalProps> = ({
  isOpen,
  onClose,
  plugins,
  onChanged,
}) => {
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [name, setName] = useState('');
  const [pluginType, setPluginType] = useState<PluginType>('local_python');
  const [description, setDescription] = useState('');
  const [configText, setConfigText] = useState('{}');
  const [isEnabled, setIsEnabled] = useState(true);
  const [requiresConfirmation, setRequiresConfirmation] = useState(false);

  const [openapiUrl, setOpenapiUrl] = useState('');
  const [mcpImportOpen, setMcpImportOpen] = useState(false);
  const [templatesOpen, setTemplatesOpen] = useState(false);
  const [mcpImportText, setMcpImportText] = useState(
    '{\n  "mcpServers": {\n    "filesystem": {\n      "command": "npx",\n      "args": ["-y", "@modelcontextprotocol/server-filesystem", "."]\n    }\n  }\n}'
  );

  const [saving, setSaving] = useState(false);
  const [inspecting, setInspecting] = useState(false);
  const [mcpStatus, setMcpStatus] = useState<{
    status: string;
    last_error: string | null;
    logs: string[];
  } | null>(null);
  const [discoveredTools, setDiscoveredTools] = useState<{ name: string; description: string }[]>([]);
  const [testOutput, setTestOutput] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setError(null);
    setDiscoveredTools([]);
    setTestOutput(null);
    if (plugins.length > 0 && !selectedId) {
      selectPlugin(plugins[0]);
    }
  }, [isOpen, plugins]);

  const selectPlugin = (p: Plugin) => {
    setSelectedId(p.id);
    setName(p.name);
    setPluginType(p.plugin_type);
    setDescription(p.description);
    setConfigText(JSON.stringify(p.config, null, 2));
    setIsEnabled(p.is_enabled);
    setRequiresConfirmation(p.requires_confirmation);
    setDiscoveredTools([]);
    setTestOutput(null);
    setError(null);
    if (p.plugin_type === 'mcp_stdio') {
      api.getPluginStatus(p.id).then(setMcpStatus).catch(() => setMcpStatus(null));
    } else {
      setMcpStatus(null);
    }
  };

  const startNew = (type: PluginType = 'local_python') => {
    setSelectedId(null);
    setName(
      type === 'local_python'
        ? '本地 Python 工具集'
        : type === 'openapi'
          ? 'OpenAPI Action'
          : 'MCP Server'
    );
    setPluginType(type);
    setDescription('');
    setConfigText(
      type === 'openapi'
        ? DEFAULT_OPENAPI_CONFIG
        : type === 'mcp_stdio'
          ? DEFAULT_MCP_STDIO
          : type === 'mcp_sse'
            ? DEFAULT_MCP_SSE
            : '{}'
    );
    setIsEnabled(true);
    setRequiresConfirmation(type !== 'local_python');
    setDiscoveredTools([]);
    setMcpStatus(null);
    setTestOutput(null);
    setError(null);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    let parsedCfg: Record<string, unknown> = {};
    try {
      parsedCfg = JSON.parse(configText || '{}');
    } catch {
      setError('配置 JSON 格式无效，请检查语法。');
      return;
    }
    setSaving(true);
    try {
      const payload: PluginPayload = {
        name: name.trim(),
        plugin_type: pluginType,
        description: description.trim(),
        config: parsedCfg,
        is_enabled: isEnabled,
        requires_confirmation: requiresConfirmation,
      };
      const saved = selectedId
        ? await api.updatePlugin(selectedId, payload)
        : await api.createPlugin(payload);
      await onChanged();
      selectPlugin(saved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSaving(false);
    }
  };

  const handleFetchOpenAPIUrl = async () => {
    if (!openapiUrl.trim()) return;
    setError(null);
    try {
      const res = await api.fetchOpenAPIUrl(openapiUrl.trim());
      let cur: Record<string, unknown> = {};
      try {
        cur = JSON.parse(configText || '{}');
      } catch {
        cur = {};
      }
      setConfigText(JSON.stringify({ ...cur, schema: res.schema }, null, 2));
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleImportMCPJson = async () => {
    setError(null);
    try {
      const parsed = JSON.parse(mcpImportText);
      const servers = parsed.mcpServers || parsed;
      await api.importMCPJson(servers);
      await onChanged();
      setMcpImportOpen(false);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleInspect = async () => {
    if (!selectedId) return;
    setInspecting(true);
    setError(null);
    try {
      const res = await api.inspectPlugin(selectedId);
      setDiscoveredTools(res.tools);
      if (res.status) setMcpStatus(res.status);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setInspecting(false);
    }
  };

  const handleRestartMcp = async () => {
    if (!selectedId) return;
    const st = await api.restartPlugin(selectedId);
    setMcpStatus(st);
  };

  const handleQuickTestTool = async (toolName: string) => {
    if (!selectedId) return;
    setTestOutput('正在执行...');
    try {
      const res = await api.testPluginTool(selectedId, toolName, {});
      setTestOutput(`${res.tool_name} => ${res.output}`);
    } catch (err) {
      setTestOutput(`错误: ${err instanceof Error ? err.message : String(err)}`);
    }
  };

  const handleDelete = async (id: string) => {
    if (!window.confirm('确认删除该插件？')) return;
    await api.deletePlugin(id);
    await onChanged();
    if (selectedId === id) startNew();
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 backdrop-blur-sm p-4">
      <div className="w-full max-w-4xl h-[84vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-3xl shadow-2xl flex flex-col overflow-hidden">
        <div className="flex items-center justify-between px-6 py-4 border-b border-[var(--border-subtle)]">
          <div className="flex items-center gap-2.5">
            <Plug className="w-5 h-5" />
            <div>
              <h2 className="text-base font-semibold">插件与 MCP 生态管理</h2>
              <p className="text-[11px] text-[var(--text-muted)]">
                支持长驻 MCP 连接池、Claude/Cursor mcpServers 导入、OpenAPI YAML/URL 导入与热重载本地工具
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

        <div className="flex-1 flex min-h-0">
          <div className="w-60 border-r border-[var(--border-subtle)] p-3 flex flex-col gap-2 overflow-y-auto bg-[var(--bg-sidebar)]">
            <button
              type="button"
              onClick={() => startNew('local_python')}
              className="flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold"
            >
              <Plus className="w-4 h-4" />
              新增插件
            </button>
            <button
              type="button"
              onClick={() => setMcpImportOpen((v) => !v)}
              className="flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs"
            >
              <Download className="w-3.5 h-3.5" />
              导入 mcpServers JSON
            </button>
            <button
              type="button"
              onClick={() => setTemplatesOpen((v) => !v)}
              className={`flex items-center justify-center gap-1.5 w-full py-1.5 px-3 rounded-full text-xs transition ${
                templatesOpen
                  ? 'bg-sky-500/15 text-sky-600 font-medium'
                  : 'bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)]'
              }`}
            >
              <Wrench className="w-3.5 h-3.5" />
              官方 MCP 模板市场
            </button>

            {templatesOpen && (
              <div className="p-2 rounded-xl bg-[var(--bg-main)] border border-[var(--border-subtle)] space-y-1.5">
                {MARKETPLACE_TEMPLATES.map((tpl) => (
                  <div
                    key={tpl.name}
                    className="p-2 rounded-lg bg-[var(--bg-surface)] space-y-1 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="font-medium truncate">{tpl.name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const created = await api.createPlugin({
                            name: tpl.name,
                            plugin_type: tpl.plugin_type,
                            description: tpl.description,
                            config: tpl.config,
                            is_enabled: true,
                            requires_confirmation: tpl.requires_confirmation,
                          });
                          await onChanged();
                          selectPlugin(created);
                          setTemplatesOpen(false);
                        }}
                        className="px-2 py-0.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-[10px] font-medium shrink-0"
                      >
                        安装
                      </button>
                    </div>
                    <p className="text-[10px] text-[var(--text-muted)] line-clamp-2">
                      {tpl.description}
                    </p>
                  </div>
                ))}
              </div>
            )}

            <div className="mt-1 space-y-1">
              {plugins.map((p) => (
                <div
                  key={p.id}
                  onClick={() => selectPlugin(p)}
                  className={`group flex items-center justify-between px-3 py-2 rounded-xl cursor-pointer transition ${
                    selectedId === p.id
                      ? 'bg-[var(--bg-surface)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/50'
                  }`}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5">
                      <span
                        className={`w-2 h-2 rounded-full ${
                          p.is_enabled ? 'bg-emerald-400' : 'bg-zinc-500'
                        }`}
                      />
                      <span className="text-sm truncate">{p.name}</span>
                    </div>
                    <div className="text-[11px] text-[var(--text-muted)] pl-3.5">
                      {p.plugin_type}
                    </div>
                  </div>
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
            {mcpImportOpen && (
              <div className="p-4 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-strong)] space-y-2">
                <div className="text-xs font-semibold">粘贴 Claude Desktop / Cursor 标准 mcpServers JSON</div>
                <textarea
                  rows={5}
                  value={mcpImportText}
                  onChange={(e) => setMcpImportText(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-[#0d0d0d] text-[#e6edf3] font-mono text-xs"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setMcpImportOpen(false)}
                    className="px-3 py-1 rounded-full text-xs text-[var(--text-muted)]"
                  >
                    取消
                  </button>
                  <button
                    type="button"
                    onClick={handleImportMCPJson}
                    className="px-4 py-1 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold"
                  >
                    一键导入
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap gap-2">
              {(['local_python', 'openapi', 'mcp_stdio', 'mcp_sse'] as PluginType[]).map((t) => (
                <button
                  key={t}
                  type="button"
                  onClick={() => startNew(t)}
                  className="px-3 py-1 rounded-full text-xs bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] border border-[var(--border-subtle)]"
                >
                  模板：{t}
                </button>
              ))}
            </div>

            {error && (
              <div className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-400 text-xs">
                {error}
              </div>
            )}

            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">插件名称 *</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">插件类型</label>
                <select
                  value={pluginType}
                  onChange={(e) => setPluginType(e.target.value as PluginType)}
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                >
                  <option value="local_python">local_python（支持热重载）</option>
                  <option value="openapi">openapi（支持 JSON/YAML/$ref）</option>
                  <option value="mcp_stdio">mcp_stdio（长驻 MCP 连接池）</option>
                  <option value="mcp_sse">mcp_sse（远程 MCP HTTP/SSE）</option>
                </select>
              </div>
            </div>

            {pluginType === 'openapi' && (
              <div className="flex gap-2">
                <input
                  type="text"
                  value={openapiUrl}
                  onChange={(e) => setOpenapiUrl(e.target.value)}
                  placeholder="输入远程 OpenAPI / Swagger JSON 或 YAML URL 一键拉取..."
                  className="flex-1 px-3.5 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                />
                <button
                  type="button"
                  onClick={handleFetchOpenAPIUrl}
                  className="px-3.5 py-1.5 rounded-xl bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium"
                >
                  从 URL 导入
                </button>
              </div>
            )}

            <div>
              <label className="block text-xs text-[var(--text-secondary)] mb-1">配置 JSON</label>
              <textarea
                rows={8}
                value={configText}
                onChange={(e) => setConfigText(e.target.value)}
                spellCheck={false}
                className="w-full px-3.5 py-2 rounded-xl bg-[#0d0d0d] text-[#e6edf3] font-mono text-xs leading-5 border border-[var(--border-subtle)] focus:outline-none resize-y"
              />
            </div>

            <div className="flex items-center gap-6">
              <label className="inline-flex items-center gap-2 text-xs cursor-pointer">
                <input
                  type="checkbox"
                  checked={isEnabled}
                  onChange={(e) => setIsEnabled(e.target.checked)}
                />
                启用该插件
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer text-amber-400">
                <input
                  type="checkbox"
                  checked={requiresConfirmation}
                  onChange={(e) => setRequiresConfirmation(e.target.checked)}
                />
                <ShieldAlert className="w-3.5 h-3.5" />
                写操作 / 高危调用需人工确认（HITL）
              </label>
            </div>

            {selectedId && (
              <div className="p-3.5 rounded-2xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-xs font-medium">
                    <span>工具探测与调试</span>
                    {mcpStatus && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] bg-[var(--bg-surface)]">
                        MCP: {mcpStatus.status}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    {pluginType === 'mcp_stdio' && (
                      <button
                        type="button"
                        onClick={handleRestartMcp}
                        className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-xs"
                      >
                        <RefreshCw className="w-3 h-3" />
                        重启进程
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={handleInspect}
                      disabled={inspecting}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs"
                    >
                      {inspecting ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Wrench className="w-3.5 h-3.5" />
                      )}
                      {pluginType === 'local_python' ? '热重载并探测' : '探测工具'}
                    </button>
                  </div>
                </div>

                {mcpStatus?.logs && mcpStatus.logs.length > 0 && (
                  <pre className="p-2 rounded-lg bg-[#0d0d0d] text-[10px] text-[#9b9b9b] max-h-24 overflow-y-auto font-mono">
                    {mcpStatus.logs.join('\n')}
                  </pre>
                )}

                {discoveredTools.length > 0 && (
                  <div className="space-y-1">
                    {discoveredTools.map((t) => (
                      <div
                        key={t.name}
                        className="flex items-center justify-between gap-2 text-xs px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)]"
                      >
                        <div className="min-w-0">
                          <span className="font-mono font-semibold">{t.name}</span>
                          <span className="text-[var(--text-muted)] ml-2">{t.description}</span>
                        </div>
                        <button
                          type="button"
                          onClick={() => handleQuickTestTool(t.name)}
                          className="inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[var(--bg-main)] hover:bg-[var(--bg-surface-hover)] text-[11px] shrink-0"
                          title="无参快速试跑"
                        >
                          <Play className="w-3 h-3" />
                          试跑
                        </button>
                      </div>
                    ))}
                  </div>
                )}

                {testOutput && (
                  <pre className="p-2.5 rounded-xl bg-[#0d0d0d] text-emerald-300 font-mono text-[11px] whitespace-pre-wrap break-all">
                    {testOutput}
                  </pre>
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
                {selectedId ? '保存插件' : '创建插件'}
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  );
};
