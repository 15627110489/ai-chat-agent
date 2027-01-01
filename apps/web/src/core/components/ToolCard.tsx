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
      className="mb-2 overflow-hidden rounded-lg border border-zinc-800 bg-zinc-900/70"
    >
      <button
        type="button"
        onClick={() => setOpen((prev) => !prev)}
        className="flex w-full items-center gap-2 px-3 py-1.5 text-left text-xs text-zinc-300 hover:bg-zinc-800/60"
      >
        <Terminal className="h-3.5 w-3.5 text-sky-400" />
        <span className="font-mono">{name}</span>
        {status === 'running' ? <Loader2 className="h-3.5 w-3.5 animate-spin text-sky-400" /> : null}
        {status === 'completed' ? <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" /> : null}
        {status === 'error' ? <XCircle className="h-3.5 w-3.5 text-rose-400" /> : null}
        <span className="ml-auto">
          {open ? <ChevronDown className="h-3.5 w-3.5" /> : <ChevronRight className="h-3.5 w-3.5" />}
        </span>
      </button>
      {open ? (
        <div className="space-y-2 border-t border-zinc-800 px-3 py-2 text-xs">
          <div>
            <div className="mb-1 text-zinc-500">参数</div>
            <pre className="overflow-x-auto rounded bg-zinc-950 p-2 font-mono text-zinc-300">
              {JSON.stringify(args, null, 2)}
            </pre>
          </div>
          {output !== undefined ? (
            <div>
              <div className="mb-1 text-zinc-500">结果</div>
              <pre className="max-h-48 overflow-auto rounded bg-zinc-950 p-2 font-mono whitespace-pre-wrap text-zinc-300">
                {output}
              </pre>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
