import React, { useEffect, useState } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeHighlight from 'rehype-highlight';
import rehypeKatex from 'rehype-katex';
import {
  AlertCircle,
  BarChart3,
  Brain,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  ExternalLink,
  FileCode2,
  FileText,
  FolderOpen,
  GitBranch,
  GitFork,
  Globe,
  Image as ImageIcon,
  Loader2,
  PanelRightOpen,
  Pencil,
  RotateCcw,
  Search,
  ShieldAlert,
  Sparkles,
  Terminal,
  ThumbsDown,
  ThumbsUp,
  Volume2,
  Wrench,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type { CanvasArtifact, Message, Provider, ToolCallRecord } from '../types';
import { MermaidBlock } from './MermaidBlock';
import type { CitationSource } from './SourcesDrawer';

export interface BranchInfo {
  index: number;
  total: number;
  siblings: string[];
}

interface MessageItemProps {
  message: Message;
  projectId?: string | null;
  providers?: Provider[];
  branchInfo?: BranchInfo;
  isStreaming?: boolean;
  disabled?: boolean;
  onSwitchBranch?: (targetMessageId: string) => void;
  onEditResend?: (message: Message, newContent: string) => void;
  onRegenerate?: (message: Message, override?: { providerId: string; model: string }) => void;
  onOpenCanvas?: (artifact: CanvasArtifact) => void;
  onOpenSources?: (sources: CitationSource[]) => void;
  onOpenUrl?: (url: string, title?: string) => void;
  onConfirmTool?: (callId: string, approved: boolean) => void;
  onBranchFromMessage?: (messageId: string) => void;
}

function normalizeMathMarkdown(md: string): string {
  return md
    .replace(/\\\[([\s\S]*?)\\\]/g, (_m, inner) => `$$${inner}$$`)
    .replace(/\\\(([\s\S]*?)\\\)/g, (_m, inner) => `$${inner}$`);
}

function injectInlineCitations(md: string, sources: CitationSource[]): string {
  if (!sources.length) return md;
  return md.replace(/\[(\d+)\](?!\()/g, (full, numStr) => {
    const idx = parseInt(numStr, 10) - 1;
    if (idx < 0 || idx >= sources.length) return full;
    const src = sources[idx];
    let domain = numStr;
    try {
      domain = new URL(src.url).hostname.replace(/^www\./, '');
    } catch {
      domain = numStr;
    }
    return `[${domain}](${src.url}#cite-${numStr})`;
  });
}

function formatDuration(ms?: number, liveSec = 0): string {
  const totalSec = ms ? Math.max(1, Math.round(ms / 1000)) : Math.max(0, Math.round(liveSec));
  if (totalSec < 60) return `${totalSec}s`;
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}m ${s}s`;
}

function extractSourcesFromToolCalls(toolCalls?: ToolCallRecord[]): CitationSource[] {
  if (!toolCalls?.length) return [];
  const seen = new Set<string>();
  const out: CitationSource[] = [];
  for (const tc of toolCalls) {
    if (!tc.output) continue;
    try {
      const parsed = JSON.parse(tc.output);
      if (Array.isArray(parsed?.results)) {
        for (const r of parsed.results) {
          if (r?.url && !seen.has(r.url)) {
            seen.add(r.url);
            out.push({ title: r.title || r.url, url: r.url, snippet: r.snippet });
          }
        }
      }
    } catch {
      // ignore
    }
  }
  return out;
}

function describeToolCall(record: ToolCallRecord): {
  icon: React.ComponentType<{ className?: string }>;
  label: string;
  detail?: string;
} {
  const args = record.arguments || {};
  const str = (k: string) => (typeof args[k] === 'string' ? (args[k] as string) : '');
  switch (record.name) {
    case 'web_search':
      return { icon: Globe, label: 'Searched the web', detail: str('query') };
    case 'deep_research':
      return { icon: Sparkles, label: 'Deep research', detail: str('topic') };
    case 'fetch_webpage': {
      let host = str('url');
      try {
        host = new URL(host).hostname.replace(/^www\./, '');
      } catch {
        // keep raw
      }
      return { icon: Globe, label: 'Read webpage', detail: host };
    }
    case 'read_file':
      return { icon: FileText, label: 'Read file', detail: str('path') };
    case 'edit_file':
      return { icon: FileCode2, label: 'Edited file', detail: str('path') };
    case 'write_file':
      return { icon: FileCode2, label: 'Wrote file', detail: str('path') };
    case 'list_dir':
      return { icon: FolderOpen, label: 'Listed directory', detail: str('path') || '.' };
    case 'search_files':
      return { icon: Search, label: 'Searched workspace', detail: str('query') };
    case 'run_command':
      return { icon: Terminal, label: 'Ran command', detail: str('command') };
    case 'git_status':
    case 'git_diff':
    case 'git_log':
    case 'git_commit':
      return { icon: GitBranch, label: record.name.replace('_', ' '), detail: str('path') || str('message') };
    case 'run_python':
    case 'code_interpreter':
      return { icon: Terminal, label: 'Analyzed with Python', detail: '' };
    case 'read_skill':
      return { icon: FileText, label: 'Read skill', detail: str('name') };
    case 'manage_goals':
      return { icon: Sparkles, label: 'Updated goals', detail: '' };
    case 'search_threads':
      return { icon: Search, label: 'Searched chats', detail: str('query') };
    case 'handoff_thread':
      return { icon: GitFork, label: 'Handed off thread', detail: str('title') };
    case 'generate_image':
      return { icon: ImageIcon, label: 'Generated image', detail: str('prompt').slice(0, 60) };
    case 'visualize_data':
      return { icon: BarChart3, label: 'Created visualization', detail: str('title') };
    case 'save_memory':
      return { icon: Brain, label: 'Updated saved memory', detail: str('content').slice(0, 60) };
    case 'delegate_subagent':
      return { icon: Sparkles, label: 'Delegated subagent', detail: str('role') || str('task').slice(0, 50) };
    default:
      return { icon: Wrench, label: record.name, detail: '' };
  }
}

const ToolCallCard: React.FC<{
  record: ToolCallRecord;
  onConfirmTool?: (callId: string, approved: boolean) => void;
  onOpenUrl?: (url: string, title?: string) => void;
}> = ({ record, onConfirmTool, onOpenUrl }) => {
  const [open, setOpen] = useState(Boolean(record.pending && record.requires_confirmation));

  let parsedOutput: Record<string, unknown> | null = null;
  if (record.output) {
    try {
      parsedOutput = JSON.parse(record.output);
    } catch {
      parsedOutput = null;
    }
  }

  const hasError = Boolean(parsedOutput && typeof parsedOutput.error === 'string' && parsedOutput.error);
  const meta = describeToolCall(record);
  const MetaIcon = meta.icon;

  const webResults = Array.isArray(parsedOutput?.results)
    ? (parsedOutput.results as { title?: string; url?: string; snippet?: string }[])
    : null;
  const chartImages = Array.isArray(parsedOutput?.images)
    ? (parsedOutput.images as { filename: string; url: string }[])
    : null;
  const outputFiles = Array.isArray(parsedOutput?.files)
    ? (parsedOutput.files as { filename: string; url: string }[])
    : null;

  return (
    <div className="my-1 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setOpen((v) => !v)}
        className="w-full flex items-center justify-between gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface)]/60 transition text-left"
      >
        <span className="flex items-center gap-2 min-w-0">
          {record.pending ? (
            <Loader2 className="w-3.5 h-3.5 text-sky-500 animate-spin shrink-0" />
          ) : hasError ? (
            <AlertCircle className="w-3.5 h-3.5 text-rose-500 shrink-0" />
          ) : (
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
          )}
          <MetaIcon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          <span className="font-medium text-[var(--text-primary)] shrink-0">{meta.label}</span>
          {meta.detail && (
            <span className="text-[var(--text-muted)] font-mono text-[11px] truncate">
              {meta.detail}
            </span>
          )}
        </span>
        <span className="flex items-center gap-1.5 shrink-0 text-[11px] text-[var(--text-muted)]">
          {webResults && <span>{webResults.length} sources</span>}
          {open ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronRight className="w-3.5 h-3.5" />}
        </span>
      </button>

      {record.pending && record.requires_confirmation && onConfirmTool && (
        <div className="px-3 py-2 bg-amber-500/10 border-t border-amber-500/25 flex items-center justify-between gap-3">
          <span className="flex items-center gap-1.5 text-amber-600 dark:text-amber-400">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            需要审批：允许执行 <code className="font-mono">{record.name}</code>？
          </span>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => onConfirmTool(record.call_id, false)}
              className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs"
            >
              拒绝
            </button>
            <button
              type="button"
              onClick={() => onConfirmTool(record.call_id, true)}
              className="px-3 py-1 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] font-semibold text-xs"
            >
              允许
            </button>
          </div>
        </div>
      )}

      {webResults && webResults.length > 0 && (
        <div className="px-3 py-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-1.5 bg-[var(--bg-sidebar)]/50">
          {webResults.slice(0, 6).map((r, i) => {
            let host = r.title || r.url || '';
            try {
              if (r.url) host = new URL(r.url).hostname.replace(/^www\./, '');
            } catch {
              // ignore
            }
            return (
              <a
                key={i}
                href={r.url}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => {
                  if (onOpenUrl && r.url && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
                    e.preventDefault();
                    onOpenUrl(r.url, r.title || host);
                  }
                }}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] text-[11px] max-w-[200px] truncate transition"
              >
                <ExternalLink className="w-2.5 h-2.5 text-[var(--text-muted)] shrink-0" />
                <span className="truncate">{host}</span>
              </a>
            );
          })}
        </div>
      )}

      {chartImages && chartImages.length > 0 && (
        <div className="p-2.5 border-t border-[var(--border-subtle)] grid grid-cols-1 sm:grid-cols-2 gap-2">
          {chartImages.map((img) => (
            <img
              key={img.url}
              src={img.url}
              alt={img.filename}
              className="rounded-lg border border-[var(--border-subtle)] max-h-72 object-contain bg-white"
            />
          ))}
        </div>
      )}

      {outputFiles && outputFiles.length > 0 && (
        <div className="px-3 py-2 border-t border-[var(--border-subtle)] flex flex-wrap gap-2">
          {outputFiles.map((f) => (
            <a
              key={f.url}
              href={f.url}
              download={f.filename}
              className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-xs"
            >
              <Download className="w-3 h-3" />
              <span>{f.filename}</span>
            </a>
          ))}
        </div>
      )}

      {open && (
        <div className="px-3 py-2 border-t border-[var(--border-subtle)] space-y-2 font-mono text-[11px] bg-[var(--bg-sidebar)] text-[var(--text-secondary)]">
          <div>
            <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-0.5">
              Input
            </div>
            <pre className="whitespace-pre-wrap break-all max-h-36 overflow-y-auto">
              {JSON.stringify(record.arguments, null, 2)}
            </pre>
          </div>
          {record.output && (
            <div>
              <div className="text-[10px] uppercase tracking-wider text-[var(--text-muted)] mb-0.5">
                Output
              </div>
              <pre className="whitespace-pre-wrap break-all max-h-48 overflow-y-auto">
                {record.output}
              </pre>
            </div>
          )}
        </div>
      )}
    </div>
  );
};

export const MessageItem: React.FC<MessageItemProps> = ({
  message,
  projectId,
  providers = [],
  branchInfo,
  isStreaming = false,
  disabled = false,
  onSwitchBranch,
  onEditResend,
  onRegenerate,
  onOpenCanvas,
  onOpenSources,
  onOpenUrl,
  onConfirmTool,
  onBranchFromMessage,
}) => {
  const { settings } = useAppStore();
  const [feedback, setFeedback] = useState<'up' | 'down' | null>(null);
  const isUser = message.role === 'user';
  const hasPendingConfirm = Boolean(
    message.tool_calls?.some((tc) => tc.pending && tc.requires_confirmation)
  );
  const hasWorkDetails = Boolean(
    message.reasoning_content || (message.tool_calls && message.tool_calls.length > 0)
  );

  const [workOpen, setWorkOpen] = useState(hasPendingConfirm || isStreaming);
  const [liveSec, setLiveSec] = useState(0);
  const [copiedAll, setCopiedAll] = useState(false);
  const [isEditing, setIsEditing] = useState(false);
  const [draft, setDraft] = useState(message.content);
  const [regenMenuOpen, setRegenMenuOpen] = useState(false);

  useEffect(() => {
    if (!isStreaming) return;
    const start = Date.now();
    const timer = window.setInterval(() => {
      setLiveSec((Date.now() - start) / 1000);
    }, 300);
    return () => window.clearInterval(timer);
  }, [isStreaming]);

  useEffect(() => {
    if (hasPendingConfirm) {
      setWorkOpen(true);
    } else if (!isStreaming && message.content) {
      setWorkOpen(false);
    }
  }, [hasPendingConfirm, isStreaming, Boolean(message.content)]);

  const sources = extractSourcesFromToolCalls(message.tool_calls);
  const enabledProviders = providers.filter((p) => p.is_enabled && p.models.length > 0);

  const handleCopyAll = async () => {
    await navigator.clipboard.writeText(message.content);
    setCopiedAll(true);
    setTimeout(() => setCopiedAll(false), 1800);
  };

  const handleSpeak = () => {
    if (!('speechSynthesis' in window)) return;
    window.speechSynthesis.cancel();
    const utter = new SpeechSynthesisUtterance(message.content);
    const voiceName = typeof settings.speech_voice === 'string' ? settings.speech_voice : '';
    const rate = typeof settings.speech_rate === 'number' ? settings.speech_rate : 1.0;
    if (voiceName) {
      const v = window.speechSynthesis.getVoices().find((item) => item.name === voiceName);
      if (v) utter.voice = v;
    }
    utter.rate = rate;
    window.speechSynthesis.speak(utter);
  };

  const submitEdit = () => {
    const trimmed = draft.trim();
    if (!trimmed || !onEditResend) return;
    setIsEditing(false);
    onEditResend(message, trimmed);
  };

  const branchNav =
    branchInfo && branchInfo.total > 1 && onSwitchBranch ? (
      <div className="inline-flex items-center gap-0.5 text-[11px] text-[var(--text-muted)] mr-1 select-none">
        <button
          type="button"
          disabled={branchInfo.index <= 0}
          onClick={() => onSwitchBranch(branchInfo.siblings[branchInfo.index - 1])}
          className="p-0.5 rounded hover:bg-[var(--bg-surface)] disabled:opacity-30"
        >
          <ChevronLeft className="w-3.5 h-3.5" />
        </button>
        <span className="font-mono px-0.5">
          {branchInfo.index + 1}/{branchInfo.total}
        </span>
        <button
          type="button"
          disabled={branchInfo.index >= branchInfo.total - 1}
          onClick={() => onSwitchBranch(branchInfo.siblings[branchInfo.index + 1])}
          className="p-0.5 rounded hover:bg-[var(--bg-surface)] disabled:opacity-30"
        >
          <ChevronRight className="w-3.5 h-3.5" />
        </button>
      </div>
    ) : null;

  const CodeBlock: React.FC<{
    inline?: boolean;
    className?: string;
    children?: React.ReactNode;
  }> = ({ inline, className, children, ...props }) => {
    const [copied, setCopied] = useState(false);
    const match = /language-(\w+)/.exec(className || '');
    const lang = match ? match[1] : '';

    const extractText = (node: React.ReactNode): string => {
      if (typeof node === 'string' || typeof node === 'number') return String(node);
      if (Array.isArray(node)) return node.map(extractText).join('');
      if (React.isValidElement<{ children?: React.ReactNode }>(node)) {
        return extractText(node.props.children);
      }
      return '';
    };

    const rawText = extractText(children).replace(/\n$/, '');

    if (inline || (!className && !rawText.includes('\n'))) {
      return (
        <code className={className} {...props}>
          {children}
        </code>
      );
    }

    if (lang.toLowerCase() === 'mermaid' && !isStreaming) {
      return <MermaidBlock code={rawText} />;
    }

    return (
      <div className="my-3.5 rounded-xl overflow-hidden border border-[var(--border-subtle)] bg-[#0d0d0d]">
        <div className="flex items-center justify-between px-3.5 py-1.5 bg-[#202020] text-xs text-[#b4b4b4]">
          <span className="font-mono">{lang || 'code'}</span>
          <div className="flex items-center gap-3">
            {onOpenCanvas && (
              <button
                type="button"
                onClick={() =>
                  onOpenCanvas({
                    title: lang ? `Canvas (${lang})` : 'Canvas Snippet',
                    language: lang || 'text',
                    code: rawText,
                  })
                }
                className="inline-flex items-center gap-1 hover:text-white transition"
              >
                <PanelRightOpen className="w-3.5 h-3.5" />
                <span>Canvas</span>
              </button>
            )}
            <button
              type="button"
              onClick={async () => {
                await navigator.clipboard.writeText(rawText);
                setCopied(true);
                setTimeout(() => setCopied(false), 1800);
              }}
              className="inline-flex items-center gap-1 hover:text-white transition"
            >
              {copied ? (
                <>
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                  <span className="text-emerald-400">已复制</span>
                </>
              ) : (
                <>
                  <Copy className="w-3.5 h-3.5" />
                  <span>复制</span>
                </>
              )}
            </button>
          </div>
        </div>
        <pre>
          <code className={`hljs ${className || ''}`} {...props}>
            {children}
          </code>
        </pre>
      </div>
    );
  };

  if (isUser) {
    return (
      <div id={`msg-${message.id}`} className="group flex flex-col items-end scroll-mt-6">
        {message.attachments && message.attachments.length > 0 && (
          <div className="flex flex-wrap justify-end gap-2 mb-2 max-w-[78%]">
            {message.attachments.map((att) =>
              att.is_image ? (
                <img
                  key={att.id}
                  src={att.url}
                  alt={att.filename}
                  className="max-h-44 rounded-2xl border border-[var(--border-subtle)] object-cover"
                />
              ) : (
                <a
                  key={att.id}
                  href={att.url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs"
                >
                  <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                  <span className="max-w-[180px] truncate">{att.filename}</span>
                </a>
              )
            )}
          </div>
        )}

        {isEditing ? (
          <div className="w-full max-w-[85%] bg-[var(--bg-surface)] border border-[var(--border-strong)] rounded-2xl p-3.5 space-y-2.5">
            <textarea
              rows={3}
              autoFocus
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              className="w-full bg-transparent text-sm focus:outline-none resize-y leading-relaxed"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setIsEditing(false);
                  setDraft(message.content);
                }}
                className="px-3.5 py-1 rounded-full text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
              >
                取消
              </button>
              <button
                type="button"
                onClick={submitEdit}
                className="px-3.5 py-1 rounded-full text-xs bg-[var(--accent-bg)] text-[var(--accent-fg)] font-medium"
              >
                发送
              </button>
            </div>
          </div>
        ) : (
          message.content && (
            <div className="max-w-[78%] px-3.5 py-2 rounded-2xl bg-[var(--bg-surface)] text-[13px] leading-[1.55] whitespace-pre-wrap break-words">
              {message.content}
            </div>
          )
        )}

        {!isStreaming && !isEditing && (
          <div className="mt-1 pr-1 flex items-center gap-1 opacity-0 group-hover:opacity-100 transition">
            {branchNav}
            <button
              type="button"
              onClick={handleCopyAll}
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="复制"
            >
              {copiedAll ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            {onEditResend && !disabled && (
              <button
                type="button"
                onClick={() => {
                  setDraft(message.content);
                  setIsEditing(true);
                }}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="编辑"
              >
                <Pencil className="w-3.5 h-3.5" />
              </button>
            )}
          </div>
        )}
      </div>
    );
  }

  // Assistant Message: Codex Desktop minimal style (no avatar, top "Worked for Xs >" bar)
  const LinkRenderer: React.FC<{ href?: string; children?: React.ReactNode }> = ({
    href = '',
    children,
  }) => {
    const isWeb = /^https?:\/\//i.test(href);
    const isFileLike =
      !isWeb &&
      (/\.(md|py|ts|tsx|js|jsx|json|css|html|yml|yaml|txt|sh|ps1)$/i.test(href) ||
        href.startsWith('file://'));

    if (isFileLike && projectId && onOpenCanvas) {
      const cleanPath = href
        .replace(/^file:\/\/\/[a-zA-Z]:\/[^/]+\//, '')
        .replace(/^\/+/, '')
        .split('#')[0];
      return (
        <button
          type="button"
          onClick={async () => {
            try {
              const f = await api.readProjectFile(projectId, cleanPath);
              onOpenCanvas({ title: f.name, language: f.language, code: f.content, filePath: f.path, projectId });
            } catch {
              // ignore if path not found
            }
          }}
          className="inline-flex items-center gap-1 text-[#2563eb] hover:underline font-medium align-baseline"
        >
          <FileText className="w-3.5 h-3.5 inline shrink-0" />
          <span>{children}</span>
        </button>
      );
    }
    if (href.includes('#cite-')) {
      const cleanUrl = href.split('#cite-')[0];
      return (
        <a
          href={cleanUrl}
          target="_blank"
          rel="noreferrer"
          onClick={(e) => {
            if (onOpenUrl && /^https?:\/\//i.test(cleanUrl) && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
              e.preventDefault();
              onOpenUrl(cleanUrl, typeof children === 'string' ? children : undefined);
            }
          }}
          className="inline-flex items-center px-1.5 py-0.5 mx-0.5 rounded-full bg-sky-500/10 text-[#2563eb] hover:bg-sky-500/20 text-[11px] font-medium no-underline align-baseline transition"
        >
          {children}
        </a>
      );
    }
    return (
      <a
        href={href}
        target="_blank"
        rel="noreferrer"
        onClick={(e) => {
          if (onOpenUrl && isWeb && !e.metaKey && !e.ctrlKey && !e.shiftKey) {
            e.preventDefault();
            onOpenUrl(href, typeof children === 'string' ? children : undefined);
          }
        }}
        className="text-[#2563eb] hover:underline"
      >
        {children}
      </a>
    );
  };

  return (
    <div id={`msg-${message.id}`} className="group space-y-2 scroll-mt-6">
      {/* ChatGPT-style Thinking & Tool Timeline Header */}
      {(hasWorkDetails || isStreaming || message.usage?.duration_ms) && (() => {
        const toolCount = message.tool_calls?.length || 0;
        const activeTool = (message.tool_calls || []).find((t) => t.pending);
        const activeMeta = activeTool ? describeToolCall(activeTool) : null;
        const durationLabel = formatDuration(message.usage?.duration_ms, liveSec);
        const summaryText = isStreaming
          ? activeMeta
            ? `${activeMeta.label}${activeMeta.detail ? ` · ${activeMeta.detail.slice(0, 32)}` : ''} (${durationLabel})`
            : message.reasoning_content
              ? `Thinking (${durationLabel})`
              : `Working (${durationLabel})`
          : message.reasoning_content && toolCount > 0
            ? `Thought for ${durationLabel} · ${toolCount} step${toolCount > 1 ? 's' : ''}`
            : message.reasoning_content
              ? `Thought for ${durationLabel}`
              : toolCount > 0
                ? `Used ${toolCount} tool${toolCount > 1 ? 's' : ''} · ${durationLabel}`
                : `Worked for ${durationLabel}`;

        return (
          <div className="space-y-1.5">
            <button
              type="button"
              onClick={() => hasWorkDetails && setWorkOpen((v) => !v)}
              className="inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] hover:text-[var(--text-primary)] transition py-0.5"
            >
              {isStreaming && (
                <span className="w-1.5 h-1.5 rounded-full bg-sky-500 animate-pulse shrink-0" />
              )}
              <span className={isStreaming ? 'font-medium text-[var(--text-secondary)]' : ''}>
                {summaryText}
              </span>
              {hasWorkDetails &&
                (workOpen ? (
                  <ChevronDown className="w-3.5 h-3.5" />
                ) : (
                  <ChevronRight className="w-3.5 h-3.5" />
                ))}
            </button>

            {workOpen && hasWorkDetails && (
              <div className="space-y-2 pl-3.5 border-l-2 border-[var(--border-subtle)]">
                {message.reasoning_content && (
                  <div className="rounded-xl bg-[var(--bg-sidebar)]/70 px-3 py-2 text-[12.5px] leading-6 text-[var(--text-secondary)] whitespace-pre-wrap max-h-64 overflow-y-auto">
                    {message.reasoning_content}
                  </div>
                )}
                {message.tool_calls && message.tool_calls.length > 0 && (
                  <div className="space-y-1">
                    {message.tool_calls.map((tc) => (
                      <ToolCallCard
                        key={tc.call_id}
                        record={tc}
                        onConfirmTool={onConfirmTool}
                        onOpenUrl={onOpenUrl}
                      />
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        );
      })()}

      {/* Main Markdown + KaTeX + Mermaid Answer */}
      <div className="min-h-[20px]">
        {message.content ? (
          <div className="markdown-body text-[13.5px] leading-[1.68]">
            <ReactMarkdown
              remarkPlugins={[remarkGfm, remarkMath]}
              rehypePlugins={[rehypeHighlight, rehypeKatex]}
              components={{ code: CodeBlock as never, a: LinkRenderer as never }}
            >
              {injectInlineCitations(normalizeMathMarkdown(message.content), sources)}
            </ReactMarkdown>
          </div>
        ) : isStreaming ? (
          <div className="flex items-center gap-1.5 py-1">
            <span className="w-2 h-2 rounded-full bg-[var(--text-muted)] animate-pulse" />
          </div>
        ) : null}
      </div>

      {/* Inline Output Artifact Cards for Created/Edited Files */}
      {!isStreaming && onOpenCanvas && (() => {
        const seen = new Set<string>();
        const fileArtifacts = (message.tool_calls || []).filter((tc) => {
          if (tc.name !== 'write_file' && tc.name !== 'edit_file') return false;
          const p = String(tc.arguments?.path || tc.arguments?.file_path || '');
          if (!p || seen.has(p)) return false;
          seen.add(p);
          return true;
        });
        if (fileArtifacts.length === 0) return null;
        return (
          <div className="flex flex-wrap gap-2 pt-1">
            {fileArtifacts.map((tc) => {
              const p = String(tc.arguments?.path || tc.arguments?.file_path || '');
              const filename = p.split(/[\\/]/).pop() || p;
              const ext = filename.split('.').pop()?.toLowerCase() || 'text';
              const fallbackCode =
                typeof tc.arguments?.content === 'string'
                  ? tc.arguments.content
                  : typeof tc.arguments?.new_text === 'string'
                    ? tc.arguments.new_text
                    : '';
              return (
                <button
                  key={tc.call_id}
                  type="button"
                  onClick={async () => {
                    if (projectId) {
                      try {
                        const f = await api.readProjectFile(projectId, p);
                        onOpenCanvas({
                          title: f.name,
                          language: f.language,
                          code: f.content,
                          filePath: f.path,
                          projectId,
                        });
                        return;
                      } catch {
                        // fallback to written content
                      }
                    }
                    onOpenCanvas({
                      title: filename,
                      language: ext,
                      code: fallbackCode,
                      filePath: p,
                      projectId: projectId || undefined,
                    });
                  }}
                  className="inline-flex items-center gap-2.5 px-3 py-2 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] hover:border-[var(--border-strong)] transition text-left"
                >
                  <FileCode2 className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  <div className="min-w-0">
                    <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                      {filename}
                    </div>
                    <div className="text-[10.5px] text-[var(--text-muted)]">
                      {tc.name === 'write_file' ? 'Created file' : 'Edited file'} · 点击在右侧打开
                    </div>
                  </div>
                  <PanelRightOpen className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0 ml-1" />
                </button>
              );
            })}
          </div>
        );
      })()}

      {/* Subtle Bottom Action Bar */}
      {!isStreaming && (
        <div className="pt-0.5 flex items-center flex-wrap gap-1">
          {sources.length > 0 && onOpenSources && (
            <button
              type="button"
              onClick={() => onOpenSources(sources)}
              className="mr-2 inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[11px] text-[var(--text-secondary)]"
            >
              <Globe className="w-3 h-3" />
              <span>Sources ({sources.length})</span>
            </button>
          )}

          <div className="flex items-center gap-0.5 opacity-0 group-hover:opacity-100 transition relative">
            {branchNav}
            <button
              type="button"
              onClick={handleCopyAll}
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="复制"
            >
              {copiedAll ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setFeedback((f) => (f === 'up' ? null : 'up'))}
              className={`p-1 rounded transition ${
                feedback === 'up'
                  ? 'text-emerald-500'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
              title="有帮助"
            >
              <ThumbsUp className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFeedback((f) => (f === 'down' ? null : 'down'))}
              className={`p-1 rounded transition ${
                feedback === 'down'
                  ? 'text-rose-500'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
              title="需改进"
            >
              <ThumbsDown className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={handleSpeak}
              className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              title="朗读"
            >
              <Volume2 className="w-3.5 h-3.5" />
            </button>
            {onBranchFromMessage && !disabled && (
              <button
                type="button"
                onClick={() => onBranchFromMessage(message.id)}
                className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                title="Branch in new chat（从此消息开新分支）"
              >
                <GitFork className="w-3.5 h-3.5" />
              </button>
            )}
            {onRegenerate && !disabled && (
              <div className="relative inline-flex items-center">
                <button
                  type="button"
                  onClick={() => onRegenerate(message)}
                  className="p-1 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  title="重新生成"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
                {enabledProviders.length > 0 && (
                  <button
                    type="button"
                    onClick={() => setRegenMenuOpen((v) => !v)}
                    className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    title="换模型重新生成"
                  >
                    <ChevronDown className="w-3 h-3" />
                  </button>
                )}
                {regenMenuOpen && (
                  <div className="absolute left-0 bottom-full mb-1 w-56 max-h-56 overflow-y-auto rounded-xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1 z-30 text-xs">
                    <div className="px-2 py-1 text-[10px] text-[var(--text-muted)]">
                      切换模型重新生成
                    </div>
                    {enabledProviders.map((p) =>
                      p.models.map((m) => (
                        <button
                          key={`${p.id}::${m}`}
                          type="button"
                          onClick={() => {
                            setRegenMenuOpen(false);
                            onRegenerate(message, { providerId: p.id, model: m });
                          }}
                          className="w-full text-left px-2 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] truncate"
                        >
                          {m} <span className="text-[var(--text-muted)]">({p.name})</span>
                        </button>
                      ))
                    )}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
