import type { McpTransport } from '@app/contracts';
import { Activity, Plug, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { parseKeyValueLines } from '../logic';
import { useMcpStore } from '../store';

export function McpSettingsTab() {
  const {
    servers,
    probeResults,
    loading,
    error,
    loadServers,
    createServer,
    updateServer,
    deleteServer,
    probeServer,
  } = useMcpStore();

  const [name, setName] = useState('');
  const [transport, setTransport] = useState<McpTransport>('stdio');
  const [command, setCommand] = useState('');
  const [argsText, setArgsText] = useState('');
  const [url, setUrl] = useState('');
  const [secretsText, setSecretsText] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    void loadServers();
  }, [loadServers]);

  const handleAdd = async () => {
    if (!name.trim()) {
      return;
    }
    try {
      const secrets = parseKeyValueLines(secretsText);
      await createServer({
        name: name.trim(),
        transport,
        command: transport === 'stdio' ? command.trim() : '',
        args: transport === 'stdio' ? argsText.split(/\s+/).filter(Boolean) : [],
        url: transport === 'http' ? url.trim() : '',
        headers: transport === 'http' ? secrets : {},
        env: transport === 'stdio' ? secrets : {},
        is_enabled: true,
      });
      setName('');
      setCommand('');
      setArgsText('');
      setUrl('');
      setSecretsText('');
      setNotice('MCP Server 已保存（密钥字段已脱敏）');
    } catch (err) {
      setNotice(err instanceof Error ? err.message : '保存失败');
    }
  };

  const inputClass =
    'w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]';

  return (
    <div data-testid="mcp-settings-tab" className="space-y-3 text-xs">
      <div className="flex items-center gap-2 text-[var(--text-secondary)]">
        <Plug className="h-3.5 w-3.5 text-[var(--accent-codex)]" />
        <span>已启用的 MCP Server 将自动透传至 Codex SDK 回合配置</span>
      </div>

      {error || notice ? (
        <div
          className={`rounded-[var(--radius-sm)] border px-3 py-2 ${
            error
              ? 'border-[var(--status-danger)] bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]'
              : 'border-[var(--status-success)] bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]'
          }`}
        >
          {error ?? notice}
        </div>
      ) : null}

      <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <div className="grid grid-cols-3 gap-2">
          <input
            data-testid="mcp-name-input"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="名称（如 Filesystem）"
            className={`col-span-2 ${inputClass}`}
          />
          <select
            value={transport}
            onChange={(e) => setTransport(e.target.value as McpTransport)}
            aria-label="传输协议"
            className={inputClass}
          >
            <option value="stdio">stdio</option>
            <option value="http">http</option>
          </select>
        </div>

        {transport === 'stdio' ? (
          <div className="grid grid-cols-2 gap-2">
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              placeholder="启动命令（如 npx）"
              className={inputClass}
            />
            <input
              value={argsText}
              onChange={(e) => setArgsText(e.target.value)}
              placeholder="参数（空格分隔）"
              className={inputClass}
            />
          </div>
        ) : (
          <input
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            placeholder="HTTP MCP URL（https://...）"
            className={inputClass}
          />
        )}

        <textarea
          value={secretsText}
          onChange={(e) => setSecretsText(e.target.value)}
          rows={2}
          placeholder={
            transport === 'stdio'
              ? '环境变量 KEY=VALUE（每行一条，保存后脱敏）'
              : 'HTTP Headers KEY=VALUE（每行一条，保存后脱敏）'
          }
          className={inputClass}
        />

        <button
          type="button"
          data-testid="mcp-add-btn"
          onClick={() => void handleAdd()}
          className="rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-1.5 font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
        >
          添加 MCP Server
        </button>
      </div>

      {loading ? (
        <div className="py-4 text-center text-[var(--text-tertiary)]">加载中…</div>
      ) : servers.length === 0 ? (
        <div className="py-4 text-center text-[var(--text-tertiary)]">暂无 MCP Server 配置</div>
      ) : (
        <div className="space-y-2">
          {servers.map((server) => {
            const probe = probeResults[server.id];
            return (
              <div
                key={server.id}
                data-testid="mcp-server-item"
                className="space-y-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={server.is_enabled}
                    onChange={() => void updateServer(server.id, { is_enabled: !server.is_enabled })}
                    aria-label={`启用 ${server.name}`}
                  />
                  <span className="font-medium text-[var(--text-primary)]">{server.name}</span>
                  <span className="rounded-[var(--radius-xs)] bg-[var(--bg-surface-active)] px-1.5 py-0.5 font-mono text-[10px] text-[var(--text-secondary)]">
                    {server.transport}
                  </span>
                  <div className="ml-auto flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => void probeServer(server.id)}
                      title="探活检测"
                      className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                    >
                      <Activity className="h-3 w-3" />
                      <span>探活</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void deleteServer(server.id)}
                      title="删除"
                      className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--status-danger)]"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
                <div className="truncate font-mono text-[11px] text-[var(--text-tertiary)]">
                  {server.transport === 'stdio'
                    ? `${server.command} ${server.args.join(' ')}`.trim()
                    : server.url}
                </div>
                {probe ? (
                  <div
                    className={`text-[11px] ${
                      probe.ok ? 'text-[var(--status-success)]' : 'text-[var(--status-danger)]'
                    }`}
                  >
                    {probe.ok ? '✅' : '❌'} {probe.message} ({probe.latency_ms}ms)
                  </div>
                ) : null}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
