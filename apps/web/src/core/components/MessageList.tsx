import type { Message, MessagePart } from '@app/contracts';
import { Loader2 } from 'lucide-react';
import { useEffect, useRef, useState, type ReactNode, type WheelEvent } from 'react';
import { getActiveBranchPath, getSiblingInfo } from '../store/messageTree';
import { MessageBubble, MessagePartView, type CanvasArtifact } from './MessageBubble';

const SCROLL_LOCK_PX = 48;

interface MessageListProps {
  messages: Message[];
  activeLeafId: string | null;
  isStreaming: boolean;
  streamingParts: MessagePart[];
  statusMessage: string;
  streamError: string | null;
  renderScrollToBottom?: (onClick: () => void) => ReactNode;
  onSelectBranch: (targetMessageId: string) => void;
  onEditResend: (parentId: string | null, newContent: string) => void;
  onRegenerate: (userMessageId: string) => void;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
}

export function MessageList({
  messages,
  activeLeafId,
  isStreaming,
  streamingParts,
  statusMessage,
  streamError,
  renderScrollToBottom,
  onSelectBranch,
  onEditResend,
  onRegenerate,
  onOpenCanvas,
}: MessageListProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const reasoningStartRef = useRef<number | null>(null);
  const [autoScroll, setAutoScroll] = useState(true);
  const [reasoningElapsedMs, setReasoningElapsedMs] = useState<number | null>(null);
  const branchMessages = getActiveBranchPath(messages, activeLeafId);

  const hasStreamingReasoning = isStreaming && streamingParts.some((p) => p.type === 'reasoning');
  const hasStreamingText = isStreaming && streamingParts.some((p) => p.type === 'text');
  const isActivelyThinking = hasStreamingReasoning && !hasStreamingText;

  useEffect(() => {
    if (!isStreaming) {
      reasoningStartRef.current = null;
      setReasoningElapsedMs(null);
      return;
    }
    if (!hasStreamingReasoning) {
      return;
    }
    if (reasoningStartRef.current === null) {
      reasoningStartRef.current = Date.now();
    }
    if (!isActivelyThinking) {
      setReasoningElapsedMs(Date.now() - reasoningStartRef.current);
      return;
    }
    const timer = window.setInterval(() => {
      if (reasoningStartRef.current !== null) {
        setReasoningElapsedMs(Date.now() - reasoningStartRef.current);
      }
    }, 100);
    return () => window.clearInterval(timer);
  }, [isStreaming, hasStreamingReasoning, isActivelyThinking]);

  const handleWheel = (event: WheelEvent<HTMLDivElement>) => {
    if (event.deltaY < 0) {
      setAutoScroll(false);
    }
  };

  const handleScroll = () => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    const distance = el.scrollHeight - el.scrollTop - el.clientHeight;
    setAutoScroll(distance <= SCROLL_LOCK_PX);
  };

  const scrollToBottom = () => {
    const el = scrollRef.current;
    if (!el) {
      return;
    }
    setAutoScroll(true);
    el.scrollTop = el.scrollHeight;
  };

  useEffect(() => {
    if (!autoScroll) {
      return;
    }
    const el = scrollRef.current;
    if (el) {
      el.scrollTop = el.scrollHeight;
    }
  }, [autoScroll, branchMessages.length, streamingParts.length, isStreaming]);

  if (branchMessages.length === 0 && !isStreaming) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-[var(--text-secondary)]">
        <h2 className="mb-2 text-2xl font-semibold text-[var(--text-primary)]">今天想做点什么？</h2>
        <p className="max-w-md text-xs leading-relaxed text-[var(--text-tertiary)]">
          支持纯 TS 微内核 + Codex SDK 单引擎流式对话、思考链折叠、工具卡片与树形分支。
          在 Mock 模式下可尝试{' '}
          <code className="rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-primary)]">
            /mock-reasoning
          </code>
          、
          <code className="rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-primary)]">
            /mock-tools
          </code>
          、
          <code className="rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-primary)]">
            /mock-canvas
          </code>
          、
          <code className="rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[var(--text-primary)]">
            /mock-error
          </code>
          。
        </p>
      </div>
    );
  }

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onWheel={handleWheel}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-4 py-6"
      >
        <div className="mx-auto flex max-w-3xl flex-col gap-5">
          {branchMessages.map((msg) => (
            <MessageBubble
              key={msg.id}
              message={msg}
              siblings={getSiblingInfo(messages, msg)}
              disabled={isStreaming}
              onSelectBranch={onSelectBranch}
              onEditResend={onEditResend}
              onRegenerate={onRegenerate}
              onOpenCanvas={onOpenCanvas}
            />
          ))}

          {isStreaming ? (
            <div data-testid="streaming-bubble" className="flex flex-col gap-1">
              {streamingParts.map((part, idx) => (
                <MessagePartView
                  key={idx}
                  part={part}
                  isReasoningStreaming={part.type === 'reasoning' && isActivelyThinking}
                  reasoningElapsedMs={part.type === 'reasoning' ? reasoningElapsedMs : null}
                  onOpenCanvas={onOpenCanvas}
                />
              ))}
              {streamingParts.length === 0 ? (
                <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{statusMessage || '正在思考…'}</span>
                </div>
              ) : (
                <span
                  aria-hidden="true"
                  className="inline-block h-1.5 w-1.5 animate-pulse rounded-[var(--radius-pill)] bg-[var(--text-secondary)]"
                />
              )}
            </div>
          ) : null}

          {streamError ? (
            <div className="rounded-[var(--radius-sm)] border border-[var(--status-danger)] bg-[var(--diff-del-bg)] px-3 py-2 text-xs text-[var(--diff-del-text)]">
              {streamError}
            </div>
          ) : null}
        </div>
      </div>

      {!autoScroll && branchMessages.length > 0 && renderScrollToBottom
        ? renderScrollToBottom(scrollToBottom)
        : null}
    </div>
  );
}
