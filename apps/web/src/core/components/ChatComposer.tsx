import type { Attachment, SandboxMode } from '@app/contracts';
import { ArrowUp, Lock, Paperclip, Plus, ShieldAlert, Square, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent, type ReactNode } from 'react';
import { slotRegistry } from '../slots/registry';

interface ChatComposerProps {
  isStreaming: boolean;
  sandboxMode: SandboxMode;
  showSandboxControl?: boolean;
  attachments: Attachment[];
  value?: string;
  onValueChange?: (next: string) => void;
  onBeforeKeyDown?: (event: KeyboardEvent<HTMLTextAreaElement>) => boolean;
  topBanner?: ReactNode;
  inlineTags?: ReactNode;
  popover?: ReactNode;
  slashTrigger?: ReactNode;
  plusButtonSlot?: ReactNode;
  sandboxSlot?: ReactNode;
  reasoningSlot?: ReactNode;
  centered?: boolean;
  placeholder?: string;
  onChangeSandbox: (mode: SandboxMode) => void;
  onUploadFile: (file: File) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatComposer({
  isStreaming,
  sandboxMode,
  showSandboxControl = true,
  attachments,
  value,
  onValueChange,
  onBeforeKeyDown,
  topBanner,
  inlineTags,
  popover,
  slashTrigger,
  plusButtonSlot,
  sandboxSlot,
  reasoningSlot,
  centered = false,
  placeholder = '输入消息…（输入 / 打开工具，Enter 发送，Shift+Enter 换行）',
  onChangeSandbox,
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

  const isWriteSandbox = sandboxMode === 'workspace_write';

  return (
    <div className={centered ? 'w-full px-6 pb-4' : 'bg-[var(--bg-canvas)] px-6 pb-4.5 pt-1'}>
      {topBanner ? <div className="mx-auto mb-2 max-w-[740px]">{topBanner}</div> : null}
      <div className="relative mx-auto max-w-[740px] rounded-[var(--radius-composer)] border border-[var(--border-default)] bg-[var(--bg-elevated)] px-3.5 pt-3 pb-2.5 shadow-[var(--shadow-composer)] transition focus-within:border-[var(--border-strong)]">
        {popover}
        {inlineTags}
        {attachments.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-0.5 text-[11.5px] text-[var(--text-primary)]"
              >
                <Paperclip className="h-3 w-3 text-[var(--text-tertiary)]" />
                <span className="max-w-40 truncate">{att.filename}</span>
                <button
                  type="button"
                  onClick={() => onRemoveAttachment(att.id)}
                  className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </span>
            ))}
          </div>
        ) : null}

        <textarea
          data-testid="composer-input"
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={handleKeyDown}
          rows={1}
          placeholder={placeholder}
          className="max-h-44 min-h-7 w-full resize-none bg-transparent text-[14.5px] leading-[1.55] text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none"
        />

        <div className="mt-2 flex h-8 items-center gap-1">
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

          {plusButtonSlot ?? (
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              title="上传附件"
              className="flex h-7 w-7 items-center justify-center rounded-[var(--radius-pill)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <Plus className="h-4 w-4" />
            </button>
          )}

          {slashTrigger}

          {showSandboxControl ? (
            sandboxSlot ?? (
              <button
                type="button"
                data-testid="sandbox-toggle-btn"
                onClick={() => onChangeSandbox(isWriteSandbox ? 'read_only' : 'workspace_write')}
                title={isWriteSandbox ? '当前：工作区可写（点击切换为只读）' : '当前：只读沙盒（点击切换为工作区可写）'}
                className={`flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[12px] font-medium transition ${
                  isWriteSandbox
                    ? 'text-[var(--accent-sandbox-write)] hover:bg-[var(--accent-sandbox-subtle)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
                }`}
              >
                {isWriteSandbox ? (
                  <ShieldAlert className="h-3.5 w-3.5" />
                ) : (
                  <Lock className="h-3.5 w-3.5" />
                )}
                <span>{isWriteSandbox ? '工作区可写' : '只读'}</span>
              </button>
            )
          ) : null}

          {toolbarSlots.map((slot) => (
            <div key={slot.id}>{slot.render()}</div>
          ))}

          <div className="ml-auto flex items-center gap-1.5">
            {reasoningSlot}
            {isStreaming ? (
              <button
                type="button"
                data-testid="composer-stop-btn"
                onClick={onStop}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary)] text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
                title="停止生成"
              >
                <Square className="h-3 w-3 fill-current" />
              </button>
            ) : (
              <button
                type="button"
                data-testid="composer-send-btn"
                onClick={submit}
                disabled={!text.trim() && attachments.length === 0}
                className="flex h-8 w-8 items-center justify-center rounded-[var(--radius-pill)] bg-[var(--accent-primary)] text-[var(--text-inverse)] transition hover:bg-[var(--accent-primary-hover)] disabled:opacity-30"
                title="发送"
              >
                <ArrowUp className="h-4 w-4 stroke-[2.25]" />
              </button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
