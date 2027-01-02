import type { SidebarMode } from '@app/contracts';
import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface SidebarModeSwitcherProps {
  mode: SidebarMode;
  onChange: (mode: SidebarMode) => void;
}

const MODE_OPTIONS: ReadonlyArray<{ value: SidebarMode; label: string; desc: string }> = [
  { value: 'codex', label: 'Codex', desc: '项目树与工作区沙盒' },
  { value: 'chatgpt', label: 'ChatGPT', desc: '扁平聊天记录视图' },
];

export function SidebarModeSwitcher({ mode, onChange }: SidebarModeSwitcherProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') setOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const activeLabel = mode === 'codex' ? 'Codex' : 'ChatGPT';

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        aria-haspopup="menu"
        aria-expanded={open}
        data-testid="sidebar-mode-trigger"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-1.5 text-[15px] font-semibold tracking-tight text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
      >
        <span>{activeLabel}</span>
        <ChevronDown className="h-3.5 w-3.5 text-[var(--text-tertiary)]" />
      </button>

      {open ? (
        <div
          role="menu"
          className="absolute top-full left-0 z-[var(--z-popover)] mt-1 w-48 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-md)]"
        >
          {MODE_OPTIONS.map((option) => {
            const selected = mode === option.value;
            return (
              <button
                key={option.value}
                type="button"
                role="menuitemradio"
                aria-checked={selected}
                data-testid={`sidebar-mode-${option.value}`}
                onClick={() => {
                  onChange(option.value);
                  setOpen(false);
                }}
                className="flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-2 text-left hover:bg-[var(--bg-surface-hover)]"
              >
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-medium text-[var(--text-primary)]">
                    {option.label}
                  </div>
                  <div className="truncate text-[11px] text-[var(--text-tertiary)]">
                    {option.desc}
                  </div>
                </div>
                {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" /> : null}
              </button>
            );
          })}
        </div>
      ) : null}
    </div>
  );
}
