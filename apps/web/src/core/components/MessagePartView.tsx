import type { MessagePart } from '@app/contracts';
import { Check, Copy, FileCode2, Paperclip } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import ReactMarkdown from 'react-markdown';
import rehypeHighlight from 'rehype-highlight';
import remarkGfm from 'remark-gfm';
import { ReasoningCard } from './ReasoningCard';
import { ToolCard } from './ToolCard';

export interface CanvasArtifact {
  artifactId: string;
  title: string;
  language: string;
  operation: 'create' | 'replace' | 'patch';
  content: string;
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

function CodeBlock({ children }: { children?: ReactNode }) {
  const [copied, setCopied] = useState(false);

  const handleCopy = () => {
    void navigator.clipboard?.writeText(extractText(children));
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

export function MessagePartView({
  part,
  isReasoningStreaming = false,
  reasoningElapsedMs = null,
  onOpenCanvas,
}: {
  part: MessagePart;
  isReasoningStreaming?: boolean;
  reasoningElapsedMs?: number | null;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
}) {
  if (part.type === 'reasoning') {
    return (
      <ReasoningCard
        text={part.text}
        isStreaming={isReasoningStreaming}
        elapsedMs={reasoningElapsedMs}
      />
    );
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
