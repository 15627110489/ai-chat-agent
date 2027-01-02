import { CheckCircle2, ChevronDown, ChevronRight, Loader2, Terminal, XCircle } from 'lucide-react';
import { useState } from 'react';

interface ToolCardProps {
  name: string;
  args: Record<string, unknown>;
  output?: string;
  status: 'running' | 'completed' | 'error';
}

export function ToolCard({ name, args, output, status }: ToolCardProps) {
  const [open, setOpen] = useState(false);

  return (
    <div
      data-testid="tool-card"
      className="mb-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)]"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
      >
        <Terminal className="h-3.5 w-3.5 text-[var(--status-info)]" />
        <span className="font-mono">{name}</span>
        {status === 'running' ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin text-[var(--status-info)]" />
        ) : null}
        {status === 'completed' ? (
          <CheckCircle2 className="h-3.5 w-3.5 text-[var(--status-success)]" />
        ) : null}
        {status === 'error' ? (
          <XCircle className="h-3.5 w-3.5 text-[var(--status-danger)]" />
        ) : null}
        <span className="ml-auto text-[var(--text-tertiary)]">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>
      {open ? (
        <div className="space-y-2 border-t border-[var(--border-subtle)] px-3 py-2 text-xs">
          <div>
            <div className="mb-1 text-[var(--text-tertiary)]">参数</div>
            <pre className="overflow-x-auto rounded-[var(--radius-sm)] bg-[var(--bg-code-block)] p-2 font-mono text-[var(--text-primary)]">
              {JSON.stringify(args, null, 2)}
            </pre>
          </div>
          {output !== undefined ? (
            <div>
              <div className="mb-1 text-[var(--text-tertiary)]">结果</div>
              <pre className="max-h-48 overflow-auto rounded-[var(--radius-sm)] bg-[var(--bg-code-block)] p-2 font-mono whitespace-pre-wrap text-[var(--text-primary)]">
                {output}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
