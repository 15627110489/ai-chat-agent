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

  return (
    <div className="relative flex min-h-0 flex-1 flex-col">
      <div
        ref={scrollRef}
        onWheel={handleWheel}
        onScroll={handleScroll}
        className="flex-1 overflow-y-auto px-6 py-6"
      >
        <div className="mx-auto flex max-w-[740px] flex-col gap-6">
          {branchMessages.map((msg, idx) => {
            let modelDivider: string | null = null;
            if (msg.role === 'assistant') {
              const currModel = (msg.model_id ?? msg.model ?? '').trim();
              let prevModel = '';
              for (let j = idx - 1; j >= 0; j -= 1) {
                const candidate = branchMessages[j];
                if (candidate && candidate.role === 'assistant') {
                  prevModel = (candidate.model_id ?? candidate.model ?? '').trim();
                  break;
                }
              }
              if (prevModel && currModel && prevModel !== currModel) {
                modelDivider = `模型已从 ${prevModel} 更改为 ${currModel}`;
              }
            }
            return (
              <div key={msg.id} className="flex flex-col gap-3">
                {modelDivider ? (
                  <div
                    data-testid="model-change-divider"
                    className="flex items-center gap-3 py-1 text-[11.5px] text-[var(--text-tertiary)]"
                  >
                    <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                    <span>{modelDivider}</span>
                    <span className="h-px flex-1 bg-[var(--border-subtle)]" />
                  </div>
                ) : null}
                <MessageBubble
                  message={msg}
                  siblings={getSiblingInfo(messages, msg)}
                  disabled={isStreaming}
                  onSelectBranch={onSelectBranch}
                  onEditResend={onEditResend}
                  onRegenerate={onRegenerate}
                  onOpenCanvas={onOpenCanvas}
                />
              </div>
            );
          })}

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
                <div className="flex items-center gap-2 text-xs text-[var(--text-tertiary)]">
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  <span>{statusMessage || '思考中...'}</span>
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
