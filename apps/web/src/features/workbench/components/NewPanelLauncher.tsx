import { Code2, FolderOpen, Globe, Terminal } from 'lucide-react';
import type { WorkbenchPanelKind } from '../store';

const TILES: ReadonlyArray<{
  kind: Exclude<WorkbenchPanelKind, 'launcher'>;
  label: string;
  desc: string;
  icon: typeof Globe;
}> = [
  { kind: 'browser', label: '浏览器', desc: '受控预览 HTTPS 与本地服务', icon: Globe },
  { kind: 'terminal', label: '终端', desc: '在绑定项目工作区运行命令', icon: Terminal },
  { kind: 'files', label: '文件', desc: '浏览项目文件树与代码', icon: FolderOpen },
  { kind: 'editor', label: '编辑器', desc: 'Canvas 预览编辑与 Split Diff', icon: Code2 },
];

export function NewPanelLauncher({
  onOpenKind,
}: {
  onOpenKind: (kind: Exclude<WorkbenchPanelKind, 'launcher'>) => void;
}) {
  return (
    <div data-testid="workbench-launcher" className="flex h-full flex-col items-center justify-center p-4">
      <div className="mb-3 text-[13px] font-medium text-[var(--text-secondary)]">新建工作台面板</div>
      <div className="grid w-full max-w-sm grid-cols-2 gap-2.5">
        {TILES.map((tile) => {
          const Icon = tile.icon;
          return (
            <button
              key={tile.kind}
              type="button"
              data-testid={`launcher-tile-${tile.kind}`}
              onClick={() => onOpenKind(tile.kind)}
              className="flex flex-col items-start gap-1.5 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3 text-left transition hover:border-[var(--border-strong)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Icon className="h-4 w-4 text-[var(--accent-codex)]" />
              <div className="text-[13px] font-medium text-[var(--text-primary)]">{tile.label}</div>
              <div className="text-[11px] leading-snug text-[var(--text-tertiary)]">{tile.desc}</div>
            </button>
          );
        })}
      </div>
    </div>
  );
}
