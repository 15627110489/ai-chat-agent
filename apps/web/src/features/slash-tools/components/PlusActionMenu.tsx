import { Camera, Paperclip, Plug, Plus, Sparkles } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import type { SlashToolId } from '@app/contracts';

interface PlusMcpItem {
  id: string;
  name: string;
  is_enabled: boolean;
}

interface PlusActionMenuProps {
  mcpServers: PlusMcpItem[];
  onUploadFile: (file: File) => void;
  onCaptureScreenshot?: () => Promise<void>;
  onSelectSkill: (id: SlashToolId) => void;
}

export function PlusActionMenu({
  mcpServers,
  onUploadFile,
  onCaptureScreenshot,
  onSelectSkill,
}: PlusActionMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!open) return;
    const onDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setOpen(false);
      }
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

  const enabledMcp = mcpServers.filter((s) => s.is_enabled);

  return (
    <div ref={containerRef} className="relative">
      <input
        ref={fileInputRef}
        data-testid="attachment-upload-input"
        type="file"
        className="hidden"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) {
            onUploadFile(file);
            e.target.value = '';
          }
        }}
      />
      <button
        type="button"
        data-testid="plus-menu-btn"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        title="添加附件、截屏或技能"
        className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-pill)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        <Plus className="h-4 w-4" />
      </button>

      {open ? (
        <div
          role="menu"
          data-testid="plus-action-menu"
          className="absolute bottom-full left-0 z-[var(--z-popover)] mb-2 w-80 max-h-96 overflow-y-auto rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1.5 shadow-[var(--shadow-md)]"
        >
          <button
            type="button"
            onClick={() => {
              setOpen(false);
              fileInputRef.current?.click();
            }}
            className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <Paperclip className="h-4 w-4 text-[var(--text-secondary)]" />
            <span>添加照片和文件</span>
            <span className="ml-auto text-[11px] text-[var(--text-tertiary)]">Ctrl+U</span>
          </button>

          {onCaptureScreenshot ? (
            <button
              type="button"
              onClick={() => {
                setOpen(false);
                void onCaptureScreenshot();
              }}
              className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-2 text-left text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Camera className="h-4 w-4 text-[var(--text-secondary)]" />
              <span>截屏并附加</span>
            </button>
          ) : null}

          <div className="my-1.5 border-t border-[var(--border-subtle)]" />
          <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-tertiary)]">
            内置模式与技能
          </div>
          {(
            [
              { id: 'search', label: 'Search 联网检索' },
              { id: 'deep_research', label: 'DeepResearch 深度调研' },
              { id: 'plan', label: 'Plan 分步规划' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => {
                onSelectSkill(item.id);
                setOpen(false);
              }}
              className="flex w-full items-center gap-2.5 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-left text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Sparkles className="h-3.5 w-3.5 text-[var(--accent-codex)]" />
              <span>{item.label}</span>
            </button>
          ))}

          {enabledMcp.length > 0 ? (
            <>
              <div className="my-1.5 border-t border-[var(--border-subtle)]" />
              <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-tertiary)]">
                已启用的 MCP Server
              </div>
              {enabledMcp.map((srv) => (
                <div
                  key={srv.id}
                  className="flex items-center gap-2 rounded-[var(--radius-sm)] px-2.5 py-1.5 text-[12.5px] text-[var(--text-secondary)]"
                >
                  <Plug className="h-3.5 w-3.5 text-[var(--status-success)]" />
                  <span className="truncate">{srv.name}</span>
                </div>
              ))}
            </>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
