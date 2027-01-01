import type { Message, MessagePart } from '@app/contracts';
import { Loader2 } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { getActiveBranchPath, getSiblingInfo } from '../store/messageTree';
import { MessageBubble, MessagePartView, type CanvasArtifact } from './MessageBubble';

interface MessageListProps {
  messages: Message[];
  activeLeafId: string | null;
  isStreaming: boolean;
  streamingParts: MessagePart[];
  statusMessage: string;
  streamError: string | null;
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
  onSelectBranch,
  onEditResend,
  onRegenerate,
  onOpenCanvas,
}: MessageListProps) {
  const bottomRef = useRef<HTMLDivElement | null>(null);
  const branchMessages = getActiveBranchPath(messages, activeLeafId);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [branchMessages.length, streamingParts.length, isStreaming]);

  if (branchMessages.length === 0 && !isStreaming) {
    return (
      <div className="flex flex-1 flex-col items-center justify-center px-6 text-center text-zinc-400">
        <h2 className="mb-2 text-xl font-semibold text-zinc-100">今天想做点什么？</h2>
        <p className="max-w-md text-xs leading-relaxed text-zinc-500">
          支持纯 TS 微内核 + Codex SDK 单引擎流式对话、思考链折叠、工具卡片与树形分支。
          在 Mock 模式下可尝试 <code className="text-zinc-300">/mock-reasoning</code>、
          <code className="text-zinc-300">/mock-tools</code>、
          <code className="text-zinc-300">/mock-canvas</code>、
          <code className="text-zinc-300">/mock-error</code>。
        </p>
      </div>
    );
  }

  return (
    <div className="flex-1 overflow-y-auto px-4 py-6">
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
              <MessagePartView key={idx} part={part} onOpenCanvas={onOpenCanvas} />
            ))}
            {streamingParts.length === 0 ? (
              <div className="flex items-center gap-2 text-xs text-zinc-400">
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                <span>{statusMessage || '正在思考…'}</span>
              </div>
            ) : null}
          </div>
        ) : null}

        {streamError ? (
          <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-3 py-2 text-xs text-rose-200">
            {streamError}
          </div>
        ) : null}

        <div ref={bottomRef} />
      </div>
    </div>
  );
}
