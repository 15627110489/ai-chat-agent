import type { Message } from '@app/contracts';
import { Check, ChevronLeft, ChevronRight, Copy, Pencil, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import type { SiblingInfo } from '../store/messageTree';
import { MessagePartView, type CanvasArtifact } from './MessagePartView';

export { MessagePartView, type CanvasArtifact };

interface MessageBubbleProps {
  message: Message;
  siblings: SiblingInfo;
  disabled: boolean;
  onSelectBranch: (targetMessageId: string) => void;
  onEditResend: (parentId: string | null, newContent: string) => void;
  onRegenerate: (userMessageId: string) => void;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
}

export function MessageBubble({
  message,
  siblings,
  disabled,
  onSelectBranch,
  onEditResend,
  onRegenerate,
  onOpenCanvas,
}: MessageBubbleProps) {
  const isUser = message.role === 'user';
  const [editing, setEditing] = useState(false);
  const [copiedMsg, setCopiedMsg] = useState(false);
  const initialText = message.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('\n');
  const [draft, setDraft] = useState(initialText);

  const handleCopyMessage = () => {
    void navigator.clipboard?.writeText(initialText);
    setCopiedMsg(true);
    setTimeout(() => setCopiedMsg(false), 1500);
  };

  const handleSaveEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed) {
      return;
    }
    setEditing(false);
    onEditResend(message.parent_id, trimmed);
  };

  return (
    <div
      data-testid="message-bubble"
      data-role={message.role}
      className={`group flex w-full ${isUser ? 'justify-end' : 'justify-start'}`}
    >
      <div className={`flex max-w-[85%] flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}>
        <div
          className={
            isUser
              ? 'rounded-[var(--radius-xl)] bg-[var(--bg-user-bubble)] px-4 py-2.5 text-sm text-[var(--text-primary)]'
              : 'w-full rounded-[var(--radius-xl)] px-1 py-1 text-[var(--text-primary)]'
          }
        >
          {editing ? (
            <div className="w-[32rem] max-w-full space-y-2">
              <textarea
                value={draft}
                onChange={(e) => setDraft(e.target.value)}
                rows={3}
                className="w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] p-2 text-sm text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
              />
              <div className="flex justify-end gap-2 text-xs">
                <button
                  type="button"
                  onClick={() => setEditing(false)}
                  className="rounded-[var(--radius-xs)] px-2.5 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  取消
                </button>
                <button
                  type="button"
                  onClick={handleSaveEdit}
                  className="rounded-[var(--radius-xs)] bg-[var(--accent-primary)] px-2.5 py-1 font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
                >
                  保存并重发
                </button>
              </div>
            </div>
          ) : (
            message.parts.map((part, idx) => (
              <MessagePartView
                key={idx}
                part={part}
                reasoningElapsedMs={message.usage?.duration_ms ?? null}
                onOpenCanvas={onOpenCanvas}
              />
            ))
          )}
        </div>

        <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-tertiary)]">
          {siblings.total > 1 ? (
            <div
              data-testid="branch-switcher"
              className="tabular-nums flex items-center gap-0.5 rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-1 py-0.5 text-[var(--text-secondary)]"
            >
              <button
                type="button"
                data-testid="branch-prev"
                disabled={disabled || !siblings.prevId}
                onClick={() => siblings.prevId && onSelectBranch(siblings.prevId)}
                className="disabled:opacity-30"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
              </button>
              <span className="px-1 font-mono">
                {siblings.index + 1}/{siblings.total}
              </span>
              <button
                type="button"
                data-testid="branch-next"
                disabled={disabled || !siblings.nextId}
                onClick={() => siblings.nextId && onSelectBranch(siblings.nextId)}
                className="disabled:opacity-30"
              >
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          ) : null}

          {isUser && !editing ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => {
                setDraft(initialText);
                setEditing(true);
              }}
              className="flex items-center gap-1 rounded-[var(--radius-xs)] px-1.5 py-0.5 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <Pencil className="h-3 w-3" />
              <span>编辑</span>
            </button>
          ) : null}

          {!isUser && initialText ? (
            <button
              type="button"
              onClick={handleCopyMessage}
              className="flex items-center gap-1 rounded-[var(--radius-xs)] px-1.5 py-0.5 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              {copiedMsg ? (
                <Check className="h-3 w-3 text-[var(--status-success)]" />
              ) : (
                <Copy className="h-3 w-3" />
              )}
              <span>{copiedMsg ? '已复制' : '复制'}</span>
            </button>
          ) : null}

          {!isUser && message.parent_id ? (
            <button
              type="button"
              disabled={disabled}
              onClick={() => message.parent_id && onRegenerate(message.parent_id)}
              className="flex items-center gap-1 rounded-[var(--radius-xs)] px-1.5 py-0.5 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)] disabled:opacity-40"
            >
              <RotateCcw className="h-3 w-3" />
              <span>重新生成</span>
            </button>
          ) : null}

          {!isUser && message.usage && message.usage.total_tokens > 0 ? (
            <span className="tabular-nums px-1 text-[var(--text-tertiary)]">
              {message.usage.total_tokens} tokens
            </span>
          ) : null}
        </div>
      </div>
    </div>
  );
}
