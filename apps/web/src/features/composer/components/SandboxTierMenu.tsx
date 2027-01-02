import type { SandboxMode } from '@app/contracts';
import { Check, ChevronDown, Lock, ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface SandboxTierOption {
  mode: SandboxMode;
  label: string;
  desc: string;
}

export const SANDBOX_TIER_OPTIONS: ReadonlyArray<SandboxTierOption> = [
  { mode: 'read_only', label: '只读沙盒', desc: '仅允许读取与分析代码，禁止修改文件' },
  { mode: 'workspace_write', label: '工作区可写', desc: '允许在当前项目目录内读写与运行受控构建' },
  {
    mode: 'danger_full_access',
    label: '完全访问',
    desc: '代理无需请求确认即可编辑工作区外的文件并访问网络',
  },
];

export function SandboxTierMenu({
  mode,
  onChange,
}: {
  mode: SandboxMode;
  onChange: (next: SandboxMode) => void;
}) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const active = SANDBOX_TIER_OPTIONS.find((item) => item.mode === mode) ?? SANDBOX_TIER_OPTIONS[0]!;
  const isDanger = mode === 'danger_full_access';
  const isWrite = mode === 'workspace_write';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="sandbox-tier-trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className={`flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[12px] font-medium transition ${
          isDanger
            ? 'bg-[var(--accent-sandbox-subtle)] text-[var(--accent-sandbox-write)]'
            : isWrite
              ? 'text-[var(--accent-sandbox-write)] hover:bg-[var(--accent-sandbox-subtle)]'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
        }`}
      >
        {isDanger || isWrite ? <ShieldAlert className="h-3.5 w-3.5" /> : <Lock className="h-3.5 w-3.5" />}
        <span>{active.label}</span>
        <ChevronDown className="h-3 w-3 opacity-70" />
      </button>

      {open ? (
        <div
          role="menu"
          data-testid="sandbox-tier-menu"
          className="absolute bottom-full left-0 z-[var(--z-popover)] mb-2 w-72 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
        >
          {SANDBOX_TIER_OPTIONS.map((option) => {
            const selected = option.mode === mode;
            const dangerOpt = option.mode === 'danger_full_access';
            return (
              <button
                key={option.mode}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                data-testid={`sandbox-option-${option.mode}`}
                onClick={() => {
                  onChange(option.mode);
                  setOpen(false);
                }}
                className="flex w-full items-start gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left hover:bg-[var(--bg-surface-hover)]"
              >
                {dangerOpt ? (
                  <ShieldAlert className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-sandbox-write)]" />
                ) : option.mode === 'workspace_write' ? (
                  <ShieldCheck className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-codex)]" />
                ) : (
                  <Lock className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--text-secondary)]" />
                )}
                <div className="min-w-0 flex-1">
                  <div className={`text-[12.5px] font-medium ${dangerOpt ? 'text-[var(--accent-sandbox-write)]' : 'text-[var(--text-primary)]'}`}>
                    {option.label}
                  </div>
                  <div className="text-[11px] leading-snug text-[var(--text-tertiary)]">
                    {option.desc}
                  </div>
                </div>
                {selected ? <Check className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" /> : null}
              </button>
            );
          })}
          {isDanger ? (
            <div className="mt-1 rounded-[var(--radius-sm)] bg-[var(--diff-del-bg)] px-2.5 py-1.5 text-[11px] text-[var(--diff-del-text)]">
              代理无需请求确认即可编辑工作区外的文件并访问网络
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
