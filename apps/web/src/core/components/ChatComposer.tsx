import type { Attachment, SandboxMode } from '@app/contracts';
import { ArrowUp, Paperclip, Square, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { slotRegistry } from '../slots/registry';

interface ChatComposerProps {
  isStreaming: boolean;
  sandboxMode: SandboxMode;
  studyMode: boolean;
  canvasMode: boolean;
  thinkLonger: boolean;
  attachments: Attachment[];
  value?: string;
  onValueChange?: (next: string) => void;
  onBeforeKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  topBanner?: ReactNode;
  inlineTags?: ReactNode;
  popover?: ReactNode;
  slashTrigger?: ReactNode;
  onChangeSandbox: (mode: SandboxMode) => void;
  onToggleMode: (mode: 'study' | 'canvas' | 'think') => void;
  onUploadFile: (file: File) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatComposer({
  isStreaming,
  sandboxMode,
  studyMode,
  canvasMode,
  thinkLonger,
  attachments,
  value,
  onValueChange,
  onBeforeKeyDown,
  topBanner,
  inlineTags,
  popover,
  slashTrigger,
  onChangeSandbox,
  onToggleMode,
  onUploadFile,
  onRemoveAttachment,
  onSend,
  onStop,
}: ChatComposerProps) {
  const [internalText, setInternalText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarSlots = slotRegistry.getAll('input-toolbar');

  const text = value !== undefined ? value : internalText;
  const setText = (next: string) => {
    if (onValueChange) {
      onValueChange(next);
    } else {
      setInternalText(next);
    }
  };

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) {
      return;
    }
    setText('');
    onSend(trimmed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.nativeEvent.isComposing || event.keyCode === 229) {
      return;
    }
    if (onBeforeKeyDown?.(event)) {
      return;
    }
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isStreaming) {
        submit();
      }
    }
  };

  const modeClass = (active: boolean) =>
    active
      ? 'rounded-[var(--radius-xs)] border border-[var(--accent-codex)] bg-[var(--accent-codex-subtle)] px-2 py-1 text-[var(--accent-codex)]'
      : 'rounded-[var(--radius-xs)] border border-[var(--border-subtle)] bg-[var(--bg-elevated)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]';

  return (
    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-canvas)] px-4 py-3">
      {topBanner}
      <div className="relative mx-auto max-w-3xl rounded-[var(--radius-composer)] border border-[var(--border-default)] bg-[var(--bg-surface)] p-3 focus-within:border-[var(--border-strong)]">
        {popover}
        {inlineTags}
        {attachments.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-0.5 text-[11px] text-[var(--text-primary)]"
              >
                <Paperclip className="h-3 w-3" />
                <span>{att.filename}</span>
                <button type="button" onClick={() => onRemoveAttachment(att.id)}>
                  <X className="h-3 w-3 text-[var(--text-tertiary)] hover:text-[var(--text-primary)]" />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <textarea
          data-testid="chat-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={2}
          placeholder="输入消息…（输入 / 打开工具，Enter 发送，Shift+Enter 换行）"
          className="w-full resize-none bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none"
        />

        <div className="mt-2 flex flex-wrap items-center gap-2 text-xs">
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
            onClick={() => fileInputRef.current?.click()}
            className="rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            title="上传附件"
          >
            <Paperclip className="h-3.5 w-3.5" />
          </button>

          {slashTrigger}

          <select
            data-testid="sandbox-select"
            value={sandboxMode}
            onChange={(e) => onChangeSandbox(e.target.value as SandboxMode)}
            className="rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none"
          >
            <option value="read_only">只读沙盒</option>
            <option value="workspace_write">工作区可写</option>
          </select>

          {toolbarSlots.map((slot) => (
            <div key={slot.id}>{slot.render()}</div>
          ))}

          <button type="button" onClick={() => onToggleMode('study')} className={modeClass(studyMode)}>
            学习
          </button>
          <button type="button" onClick={() => onToggleMode('canvas')} className={modeClass(canvasMode)}>
            Canvas
          </button>
          <button type="button" onClick={() => onToggleMode('think')} className={modeClass(thinkLonger)}>
            深度思考
          </button>

          <div className="ml-auto">
            {isStreaming ? (
              <button
                type="button"
                data-testid="stop-button"
                onClick={onStop}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--status-danger)] text-[var(--text-inverse)] hover:opacity-90"
                title="停止生成"
              >
                <Square className="h-3.5 w-3.5 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="send-button"
                onClick={submit}
                disabled={!text.trim() && attachments.length === 0}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary)] text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)] disabled:opacity-35"
                title="发送"
              >
                <ArrowUp className="h-4 w-4" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
