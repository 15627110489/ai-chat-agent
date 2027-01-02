import type { SandboxMode } from '@app/contracts';
import { Play, Terminal } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { getDesktopAuthHeaders } from '../../../core/api/desktopToken';

interface TerminalLog {
  command: string;
  stdout: string;
  stderr: string;
  exitCode: number;
  durationMs: number;
}

export function TerminalPanel({
  projectId,
  sandboxMode,
}: {
  projectId: string | null;
  sandboxMode: SandboxMode;
}) {
  const [command, setCommand] = useState('');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [logs, setLogs] = useState<TerminalLog[]>([]);

  const runCommand = async () => {
    const trimmed = command.trim();
    if (!trimmed || !projectId) return;
    setRunning(true);
    setError(null);
    setCommand('');
    try {
      const authHeaders = await getDesktopAuthHeaders();
      const response = await fetch(`/api/projects/${projectId}/terminal/exec`, {
        method: 'POST',
        headers: { ...authHeaders, 'Content-Type': 'application/json' },
        body: JSON.stringify({ command: trimmed, sandbox_mode: sandboxMode }),
      });
      const data = (await response.json()) as Partial<TerminalLog> & { message?: string; code?: string };
      if (!response.ok) {
        setError(data.message ?? `HTTP ${response.status}`);
        return;
      }
      setLogs((prev) => [
        ...prev,
        {
          command: trimmed,
          stdout: data.stdout ?? '',
          stderr: data.stderr ?? '',
          exitCode: data.exitCode ?? 0,
          durationMs: data.durationMs ?? 0,
        },
      ]);
    } catch (err) {
      setError(err instanceof Error ? err.message : '命令执行失败');
    } finally {
      setRunning(false);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter' && !running) {
      event.preventDefault();
      void runCommand();
    }
  };

  return (
    <div data-testid="terminal-panel" className="flex h-full flex-col gap-2 text-xs">
      {!projectId ? (
        <div className="flex flex-1 items-center justify-center text-center text-[var(--text-tertiary)]">
          请先选择绑定了本地目录的项目以使用终端。
        </div>
      ) : (
        <>
          <div className="flex-1 space-y-2 overflow-y-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-code-block)] p-2.5 font-mono text-[11.5px]">
            {logs.length === 0 ? (
              <div className="flex items-center gap-1.5 text-[var(--text-tertiary)]">
                <Terminal className="h-3.5 w-3.5" />
                <span>已就绪（当前沙盒：{sandboxMode}）</span>
              </div>
            ) : (
              logs.map((entry, idx) => (
                <div key={idx} className="space-y-1 border-b border-[var(--border-subtle)] pb-2 last:border-b-0">
                  <div className="text-[var(--text-link)]">$ {entry.command}</div>
                  {entry.stdout ? <pre className="whitespace-pre-wrap text-[var(--text-primary)]">{entry.stdout}</pre> : null}
                  {entry.stderr ? <pre className="whitespace-pre-wrap text-[var(--status-danger)]">{entry.stderr}</pre> : null}
                  <div className="tabular-nums text-[10.5px] text-[var(--text-tertiary)]">
                    exit {entry.exitCode} · {entry.durationMs}ms
                  </div>
                </div>
              ))
            )}
          </div>

          {error ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--status-danger)] bg-[var(--diff-del-bg)] px-2.5 py-1.5 text-[11.5px] text-[var(--diff-del-text)]">
              {error}
            </div>
          ) : null}

          <div className="flex items-center gap-1.5">
            <input
              value={command}
              onChange={(e) => setCommand(e.target.value)}
              onKeyDown={handleKeyDown}
              placeholder={sandboxMode === 'read_only' ? '只读沙盒下禁止执行命令…' : '输入命令并回车执行…'}
              className="h-8 min-w-0 flex-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 font-mono text-xs text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
            />
            <button
              type="button"
              disabled={running || !command.trim()}
              onClick={() => void runCommand()}
              className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-sm)] bg-[var(--accent-primary)] text-[var(--text-inverse)] disabled:opacity-35"
            >
              <Play className="h-3.5 w-3.5" />
            </button>
          </div>
        </>
      )}
    </div>
  );
}
