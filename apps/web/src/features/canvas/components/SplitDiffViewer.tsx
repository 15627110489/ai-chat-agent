import type { DiffCellKind, SplitDiffRow } from '../diff';

interface SplitDiffViewerProps {
  rows: ReadonlyArray<SplitDiffRow>;
  added: number;
  removed: number;
}

function cellBg(kind: DiffCellKind): string {
  if (kind === 'add') return 'bg-[var(--diff-add-bg)] text-[var(--diff-add-text)]';
  if (kind === 'del') return 'bg-[var(--diff-del-bg)] text-[var(--diff-del-text)]';
  if (kind === 'empty') return 'bg-[var(--bg-surface)] text-[var(--text-tertiary)]';
  return 'text-[var(--text-primary)]';
}

export function SplitDiffViewer({ rows, added, removed }: SplitDiffViewerProps) {
  return (
    <div className="overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-code-block)]">
      <div className="flex items-center justify-between border-b border-[var(--border-subtle)] bg-[var(--bg-code-header)] px-3 py-1.5 text-xs">
        <span className="font-medium text-[var(--text-secondary)]">Split Diff</span>
        <div className="tabular-nums flex items-center gap-2 font-mono">
          <span className="text-[var(--diff-add-text)]">+{added}</span>
          <span className="text-[var(--diff-del-text)]">-{removed}</span>
        </div>
      </div>

      <div className="overflow-x-auto font-mono text-xs leading-5">
        {rows.length === 0 ? (
          <div className="px-3 py-4 text-center text-[var(--text-tertiary)]">暂无内容差异</div>
        ) : (
          rows.map((row, idx) => (
            <div
              key={idx}
              className="grid min-w-[320px] grid-cols-2 divide-x divide-[var(--border-subtle)]"
            >
              <div className={`flex min-w-0 ${cellBg(row.leftKind)}`}>
                <span className="tabular-nums w-8 shrink-0 select-none px-1.5 text-right text-[var(--text-tertiary)]">
                  {row.leftLineNo ?? ''}
                </span>
                <span className="min-w-0 flex-1 overflow-x-auto whitespace-pre px-1.5">
                  {row.leftKind === 'del' ? `- ${row.leftText}` : row.leftText}
                </span>
              </div>
              <div className={`flex min-w-0 ${cellBg(row.rightKind)}`}>
                <span className="tabular-nums w-8 shrink-0 select-none px-1.5 text-right text-[var(--text-tertiary)]">
                  {row.rightLineNo ?? ''}
                </span>
                <span className="min-w-0 flex-1 overflow-x-auto whitespace-pre px-1.5">
                  {row.rightKind === 'add' ? `+ ${row.rightText}` : row.rightText}
                </span>
              </div>
            </div>
          ))
        )}
      </div>
    </div>
  );
}
