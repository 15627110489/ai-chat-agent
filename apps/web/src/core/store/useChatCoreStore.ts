import type { Message, MessagePart, SSEEvent } from '@app/contracts';
import { create } from 'zustand';

export interface StreamingState {
  isStreaming: boolean;
  turnId: string | null;
  statusMessage: string;
  parts: MessagePart[];
  error: string | null;
}

interface ChatCoreStore {
  currentSessionId: string | null;
  messages: Message[];
  activeLeafId: string | null;
  streaming: StreamingState;
  setSessionSnapshot: (sessionId: string | null, messages: Message[], activeLeafId: string | null) => void;
  setActiveLeafId: (leafId: string | null) => void;
  appendLocalUserMessage: (message: Message) => void;
  startStreaming: () => void;
  applyStreamEvent: (event: SSEEvent) => void;
  finishStreaming: (errorMessage?: string | null) => void;
}

const EMPTY_STREAMING: StreamingState = {
  isStreaming: false,
  turnId: null,
  statusMessage: '',
  parts: [],
  error: null,
};

function appendOrUpdateText(parts: MessagePart[], type: 'reasoning' | 'text', content: string): MessagePart[] {
  const next = [...parts];
  const last = next.at(-1);
  if (last && last.type === type) {
    next[next.length - 1] = { type, text: last.text + content };
  } else {
    next.push({ type, text: content });
  }
  return next;
}

export const useChatCoreStore = create<ChatCoreStore>((set) => ({
  currentSessionId: null,
  messages: [],
  activeLeafId: null,
  streaming: EMPTY_STREAMING,

  setSessionSnapshot: (sessionId, messages, activeLeafId) =>
    set({
      currentSessionId: sessionId,
      messages,
      activeLeafId,
      streaming: EMPTY_STREAMING,
    }),

  setActiveLeafId: (leafId) => set({ activeLeafId: leafId }),

  appendLocalUserMessage: (message) =>
    set((state) => ({
      messages: [...state.messages, message],
      activeLeafId: message.id,
    })),

  startStreaming: () =>
    set({
      streaming: {
        isStreaming: true,
        turnId: null,
        statusMessage: '正在思考…',
        parts: [],
        error: null,
      },
    }),

  applyStreamEvent: (event) =>
    set((state) => {
      const current = state.streaming;
      if (event.type === 'status') {
        return { streaming: { ...current, statusMessage: event.message } };
      }
      if (event.type === 'reasoning') {
        return {
          streaming: {
            ...current,
            parts: appendOrUpdateText(current.parts, 'reasoning', event.content),
          },
        };
      }
      if (event.type === 'delta') {
        return {
          streaming: {
            ...current,
            parts: appendOrUpdateText(current.parts, 'text', event.content),
          },
        };
      }
      if (event.type === 'tool_call') {
        return {
          streaming: {
            ...current,
            parts: [
              ...current.parts,
              {
                type: 'tool',
                callId: event.call_id,
                name: event.name,
                arguments: event.arguments,
                status: 'running',
              },
            ],
          },
        };
      }
      if (event.type === 'tool_result') {
        const nextParts = current.parts.map((part) =>
          part.type === 'tool' && part.callId === event.call_id
            ? {
                ...part,
                output: event.output,
                status: event.is_error ? ('error' as const) : ('completed' as const),
              }
            : part,
        );
        return { streaming: { ...current, parts: nextParts } };
      }
      if (event.type === 'canvas_patch') {
        return {
          streaming: {
            ...current,
            parts: [
              ...current.parts,
              {
                type: 'canvas_patch',
                artifactId: event.artifact_id,
                title: event.title,
                language: event.language,
                operation: event.operation,
                content: event.content,
              },
            ],
          },
        };
      }
      if (event.type === 'done') {
        return { streaming: { ...current, turnId: event.turn_id, statusMessage: '' } };
      }
      return {
        streaming: {
          ...current,
          error: `${event.code}: ${event.message}`,
          statusMessage: '',
        },
      };
    }),

  finishStreaming: (errorMessage = null) =>
    set({
      streaming: {
        ...EMPTY_STREAMING,
        error: errorMessage,
      },
    }),
}));
