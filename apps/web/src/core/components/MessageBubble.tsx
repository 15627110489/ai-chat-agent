import type { Message, MessagePart } from '@app/contracts';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  FileCode2,
  Paperclip,
  Pencil,
  RotateCcw,
} from 'lucide-react';
import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import type { SiblingInfo } from '../store/messageTree';
import { ReasoningCard } from './ReasoningCard';
import { ToolCard } from './ToolCard';

export interface CanvasArtifact {
  artifactId: string;
  title: string;
  language: string;
  operation: 'create' | 'replace' | 'patch';
  content: string;
}

interface MessageBubbleProps {
  message: Message;
  siblings: SiblingInfo;
  disabled: boolean;
  onSelectBranch: (targetMessageId: string) => void;
  onEditResend: (parentId: string | null, newContent: string) => void;
  onRegenerate: (userMessageId: string) => void;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
}

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    const raw = extractText(children);
    void navigator.clipboard?.writeText(raw);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <div className="group relative my-2 overflow-hidden rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-code-block)]">
      <button
        type="button"
        onClick={handleCopy}
        className="absolute top-2 right-2 flex items-center gap-1 rounded-[var(--radius-xs)] bg-[var(--bg-code-header)] px-2 py-1 text-[11px] text-[var(--text-secondary)] opacity-0 transition group-hover:opacity-100 hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        {copied ? (
          <Check className="h-3 w-3 text-[var(--status-success)]" />
        ) : (
          <Copy className="h-3 w-3" />
        )}
        <span>{copied ? '已复制' : '复制'}</span>
      </button>
      <pre className="overflow-x-auto p-3 text-xs leading-relaxed text-[var(--text-primary)]">
        {children}
      </pre>
    </div>
  );
}

function extractText(node: ReactNode): string {
  if (typeof node === 'string' || typeof node === 'number') {
    return String(node);
  }
  if (Array.isArray(node)) {
    return node.map(extractText).join('');
  }
  if (node && typeof node === 'object' && 'props' in node) {
    const props = (node as { props?: { children?: ReactNode } }).props;
    return extractText(props?.children);
  }
  return '';
}

export function MessagePartView({
  part,
  onOpenCanvas,
}: {
  part: MessagePart;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
}) {
  if (part.type === 'reasoning') {
    return <ReasoningCard text={part.text} />;
  }
  if (part.type === 'tool') {
    return (
      <ToolCard
        name={part.name}
        args={part.arguments}
        output={part.output}
        status={part.status}
      />
    );
  }
  if (part.type === 'canvas_patch') {
    return (
      <button
        type="button"
        onClick={() => onOpenCanvas(part)}
        className="mb-2 flex items-center gap-2 rounded-[var(--radius-md)] border border-[var(--accent-codex)] bg-[var(--accent-codex-subtle)] px-3 py-2 text-left text-xs text-[var(--text-primary)] hover:opacity-90"
      >
        <FileCode2 className="h-4 w-4 text-[var(--accent-codex)]" />
        <span className="font-medium">{part.title}</span>
        <span className="text-[var(--text-secondary)]">({part.language})</span>
      </button>
    );
  }
  if (part.type === 'attachment') {
    return (
      <a
        href={part.url}
        target="_blank"
        rel="noreferrer"
        className="mb-2 inline-flex items-center gap-1.5 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2.5 py-1 text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
      >
        <Paperclip className="h-3.5 w-3.5" />
        <span>{part.filename}</span>
      </a>
    );
  }
  return (
    <div className="markdown-body text-sm leading-relaxed text-[var(--text-primary)]">
      <ReactMarkdown
        remarkPlugins={[remarkGfm]}
        rehypePlugins={[rehypeHighlight]}
        components={{ pre: CodeBlock }}
      >
        {part.text}
      </ReactMarkdown>
    </div>
  );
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
  const initialText = message.parts
    .filter((p): p is { type: 'text'; text: string } => p.type === 'text')
    .map((p) => p.text)
    .join('\n');
  const [draft, setDraft] = useState(initialText);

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
      <div className={`max-w-[85%] ${isUser ? 'items-end' : 'items-start'} flex flex-col gap-1`}>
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
              <MessagePartView key={idx} part={part} onOpenCanvas={onOpenCanvas} />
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
        </div>
      </div>
    </div>
  );
}
