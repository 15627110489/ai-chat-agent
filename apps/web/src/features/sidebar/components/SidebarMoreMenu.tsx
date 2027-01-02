import { ChevronRight, FileCode2, MoreHorizontal, Plug, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

interface SidebarMoreMenuProps {
  onOpenPlugins: () => void;
  onStartCanvas: () => void;
  onStartDeepPlan: () => void;
}

export function SidebarMoreMenu({
  onOpenPlugins,
  onStartCanvas,
  onStartDeepPlan,
}: SidebarMoreMenuProps) {
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) setOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [open]);

  const itemClass =
    'flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]';

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="sidebar-more-btn"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-8 w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 text-[13px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        <MoreHorizontal className="h-4 w-4" />
        <span>更多</span>
        <ChevronRight className="ml-auto h-3.5 w-3.5 text-[var(--text-tertiary)]" />
      </button>

      {open ? (
        <div
          role="menu"
          data-testid="sidebar-more-menu"
          className="absolute top-0 left-full z-[var(--z-popover)] ml-1 w-44 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-md)]"
        >
          <button type="button" onClick={() => { setOpen(false); onOpenPlugins(); }} className={itemClass}>
            <Plug className="h-3.5 w-3.5 text-[var(--accent-codex)]" />
            <span>插件</span>
          </button>
          <button type="button" onClick={() => { setOpen(false); onStartCanvas(); }} className={itemClass}>
            <FileCode2 className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>画布</span>
          </button>
          <button type="button" onClick={() => { setOpen(false); onStartDeepPlan(); }} className={itemClass}>
            <Sparkles className="h-3.5 w-3.5 text-[var(--text-secondary)]" />
            <span>深度规划</span>
          </button>
        </div>
      ) : null}
    </div>
  );
}
