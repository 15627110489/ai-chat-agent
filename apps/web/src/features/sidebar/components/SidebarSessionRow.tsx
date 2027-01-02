import type { SessionSummary } from '@app/contracts';
import { Pencil, Pin, Trash2 } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';

interface SidebarSessionRowProps {
  session: SessionSummary;
  active: boolean;
  showSandboxBadge?: boolean;
  running?: boolean;
  onSelect: (sessionId: string) => void;
  onTogglePin: (session: SessionSummary) => void;
  onRename: (sessionId: string, title: string) => void;
  onDelete: (sessionId: string) => void;
}

export function SidebarSessionRow({
  session,
  active,
  showSandboxBadge = false,
  running = false,
  onSelect,
  onTogglePin,
  onRename,
  onDelete,
}: SidebarSessionRowProps) {
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(session.title);

  const commitRename = () => {
    const trimmed = draft.trim();
    setEditing(false);
    if (trimmed && trimmed !== session.title) {
      onRename(session.id, trimmed);
    }
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      commitRename();
    } else if (event.key === 'Escape') {
      setDraft(session.title);
      setEditing(false);
    }
  };

  return (
    <div
      data-testid="session-item"
      className={`group flex h-[34px] items-center gap-1 rounded-[var(--radius-sm)] px-2.5 text-sm transition ${
        active
          ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {running ? (
        <span
          aria-label="运行中"
          className="h-2 w-2 shrink-0 animate-pulse rounded-[var(--radius-pill)] bg-[var(--status-info)]"
        />
      ) : null}

      {editing ? (
        <input
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          onBlur={commitRename}
          onKeyDown={handleKeyDown}
          autoFocus
          aria-label="重命名会话"
          className="min-w-0 flex-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-1.5 py-0.5 text-xs text-[var(--text-primary)] outline-none"
        />
      ) : (
        <button
          type="button"
          onClick={() => onSelect(session.id)}
          className="flex min-w-0 flex-1 items-center gap-1.5 text-left"
        >
          <span className="truncate text-xs">{session.title}</span>
          {showSandboxBadge ? (
            <span className="shrink-0 rounded-[var(--radius-xs)] bg-[var(--accent-codex-subtle)] px-1 py-0.5 font-mono text-[10px] text-[var(--accent-codex)]">
              {session.sandbox_mode === 'workspace_write' ? 'write' : 'ro'}
            </span>
          ) : null}
        </button>
      )}

      {!editing ? (
        <div className="flex shrink-0 items-center gap-0.5 opacity-0 transition group-hover:opacity-100 group-focus-within:opacity-100">
          <button
            type="button"
            title="重命名"
            onClick={() => {
              setDraft(session.title);
              setEditing(true);
            }}
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
          >
            <Pencil className="h-3 w-3" />
          </button>
          <button
            type="button"
            title={session.is_pinned ? '取消置顶' : '置顶'}
            onClick={() => onTogglePin(session)}
            className={`rounded-[var(--radius-xs)] p-1 hover:text-[var(--status-warning)] ${
              session.is_pinned ? 'text-[var(--status-warning)]' : 'text-[var(--text-tertiary)]'
            }`}
          >
            <Pin className="h-3 w-3" />
          </button>
          <button
            type="button"
            title="删除会话"
            onClick={() => onDelete(session.id)}
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:text-[var(--status-danger)]"
          >
            <Trash2 className="h-3 w-3" />
          </button>
        </div>
      ) : null}
    </div>
  );
}
