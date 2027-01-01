import type { Attachment, ReasoningEffort, SandboxMode } from '@app/contracts';
import { ArrowUp, Paperclip, Square, X } from 'lucide-react';
import { useRef, useState, type KeyboardEvent } from 'react';
import { slotRegistry } from '../slots/registry';

interface ChatComposerProps {
  isStreaming: boolean;
  sandboxMode: SandboxMode;
  reasoningEffort: ReasoningEffort;
  studyMode: boolean;
  canvasMode: boolean;
  thinkLonger: boolean;
  attachments: Attachment[];
  onChangeSandbox: (mode: SandboxMode) => void;
  onChangeReasoning: (effort: ReasoningEffort) => void;
  onToggleMode: (mode: 'study' | 'canvas' | 'think') => void;
  onUploadFile: (file: File) => void;
  onRemoveAttachment: (id: string) => void;
  onSend: (text: string) => void;
  onStop: () => void;
}

export function ChatComposer({
  isStreaming,
  sandboxMode,
  reasoningEffort,
  studyMode,
  canvasMode,
  thinkLonger,
  attachments,
  onChangeSandbox,
  onChangeReasoning,
  onToggleMode,
  onUploadFile,
  onRemoveAttachment,
  onSend,
  onStop,
}: ChatComposerProps) {
  const [text, setText] = useState('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const toolbarSlots = slotRegistry.getAll('input-toolbar');

  const submit = () => {
    const trimmed = text.trim();
    if (!trimmed && attachments.length === 0) {
      return;
    }
    setText('');
    onSend(trimmed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      if (!isStreaming) {
        submit();
      }
    }
  };

  return (
    <div className="border-t border-zinc-800 bg-zinc-950 px-4 py-3">
      <div className="mx-auto max-w-3xl rounded-2xl border border-zinc-800 bg-zinc-900/90 p-3">
        {attachments.length > 0 ? (
          <div className="mb-2 flex flex-wrap gap-1.5">
            {attachments.map((att) => (
              <span
                key={att.id}
                className="inline-flex items-center gap-1 rounded-md border border-zinc-700 bg-zinc-800 px-2 py-0.5 text-[11px] text-zinc-200"
              >
                <Paperclip className="h-3 w-3" />
                <span>{att.filename}</span>
                <button type="button" onClick={() => onRemoveAttachment(att.id)}>
                  <X className="h-3 w-3 text-zinc-400 hover:text-zinc-100" />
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
          placeholder="输入消息…（Enter 发送，Shift+Enter 换行）"
          className="w-full resize-none bg-transparent text-sm text-zinc-100 placeholder-zinc-500 outline-none"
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
            className="rounded-md border border-zinc-700 bg-zinc-800 p-1.5 text-zinc-300 hover:bg-zinc-700"
            title="上传附件"
          >
            <Paperclip className="h-3.5 w-3.5" />
          </button>

          <select
            data-testid="sandbox-select"
            value={sandboxMode}
            onChange={(e) => onChangeSandbox(e.target.value as SandboxMode)}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-200 outline-none"
          >
            <option value="read_only">只读沙盒</option>
            <option value="workspace_write">工作区可写</option>
          </select>

          <select
            data-testid="reasoning-effort-select"
            value={reasoningEffort}
            onChange={(e) => onChangeReasoning(e.target.value as ReasoningEffort)}
            className="rounded-md border border-zinc-700 bg-zinc-800 px-2 py-1 text-xs text-zinc-200 outline-none"
          >
            <option value="low">推理: 低 (快)</option>
            <option value="medium">推理: 中</option>
            <option value="high">推理: 高</option>
          </select>

          <button
            type="button"
            onClick={() => onToggleMode('study')}
            className={`rounded-md px-2 py-1 ${
              studyMode ? 'bg-emerald-600/30 text-emerald-200' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            学习
          </button>
          <button
            type="button"
            onClick={() => onToggleMode('canvas')}
            className={`rounded-md px-2 py-1 ${
              canvasMode ? 'bg-indigo-600/30 text-indigo-200' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            Canvas
          </button>
          <button
            type="button"
            onClick={() => onToggleMode('think')}
            className={`rounded-md px-2 py-1 ${
              thinkLonger ? 'bg-amber-600/30 text-amber-200' : 'bg-zinc-800 text-zinc-400'
            }`}
          >
            深度思考
          </button>

          {toolbarSlots.map((slot) => (
            <div key={slot.id}>{slot.render()}</div>
          ))}

          <div className="ml-auto">
            {isStreaming ? (
              <button
                type="button"
                data-testid="stop-button"
                onClick={onStop}
                className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-600 text-white hover:bg-rose-500"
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
                className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-100 text-zinc-900 hover:bg-white disabled:opacity-40"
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
