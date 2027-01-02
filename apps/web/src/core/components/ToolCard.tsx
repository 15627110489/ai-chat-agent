import { CheckCircle2, ChevronDown, ChevronRight, Loader2, ShieldAlert, Terminal, XCircle } from 'lucide-react';
import { useState } from 'react';

interface ToolCardProps {
  name: string;
  args: Record<string, unknown>;
  output?: string;
  status: 'running' | 'completed' | 'error';
  riskLevel?: 'low' | 'medium' | 'high';
  approvalState?: 'pending' | 'approved' | 'rejected';
  onApprove?: () => void;
  onReject?: () => void;
}

const HIGH_RISK_RE = /(delete|remove|drop|rm|destroy|exec|shell|sudo|push|deploy|write_file|format)/i;

export function ToolCard({
  name,
  args,
  output,
  status,
  riskLevel,
  approvalState,
  onApprove,
  onReject,
}: ToolCardProps) {
  const [open, setOpen] = useState(false);
  const [localDecision, setLocalDecision] = useState<'pending' | 'approved' | 'rejected'>('pending');
  const effectiveRisk = riskLevel ?? (HIGH_RISK_RE.test(name) ? 'high' : 'low');
  const effectiveDecision = approvalState ?? localDecision;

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
        {effectiveRisk === 'high' ? (
          <span
            data-testid="tool-risk-badge"
            className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--diff-del-bg)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--diff-del-text)]"
          >
            <ShieldAlert className="h-3 w-3" />
            <span>高风险</span>
          </span>
        ) : effectiveRisk === 'medium' ? (
          <span className="rounded-[var(--radius-xs)] bg-[var(--bg-surface-active)] px-1.5 py-0.5 text-[10px] text-[var(--status-warning)]">
            中风险
          </span>
        ) : null}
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
      {effectiveRisk === 'high' && (onApprove || onReject || status === 'running') ? (
        <div className="flex items-center gap-2 border-t border-[var(--border-subtle)] bg-[var(--diff-del-bg)] px-3 py-1.5 text-xs">
          {effectiveDecision === 'pending' ? (
            <>
              <span className="text-[var(--diff-del-text)]">高危操作需要二次确认</span>
              <button
                type="button"
                data-testid="tool-approve-btn"
                onClick={() => {
                  setLocalDecision('approved');
                  onApprove?.();
                }}
                className="ml-auto rounded-[var(--radius-xs)] bg-[var(--accent-primary)] px-2 py-0.5 text-[11px] text-[var(--text-inverse)]"
              >
                确认执行
              </button>
              <button
                type="button"
                data-testid="tool-reject-btn"
                onClick={() => {
                  setLocalDecision('rejected');
                  onReject?.();
                }}
                className="rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11px] text-[var(--text-secondary)]"
              >
                拒绝
              </button>
            </>
          ) : (
            <span className="text-[var(--text-secondary)]">
              {effectiveDecision === 'approved' ? '已确认允许执行' : '已拒绝执行'}
            </span>
          )}
        </div>
      ) : null}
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
