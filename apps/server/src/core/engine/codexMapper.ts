import type { SSEEvent } from '@app/contracts';
import { ErrorCode } from '@app/contracts';
import type { ThreadEvent, ThreadItem } from '@openai/codex-sdk';

export interface MapperState {
  turnId: string;
  codexThreadId: string | null;
  reasoningByItem: Map<string, string>;
  messageByItem: Map<string, string>;
  promptTokens: number;
  completionTokens: number;
  cachedInputTokens: number;
}

export function createMapperState(turnId: string, codexThreadId: string | null): MapperState {
  return {
    turnId,
    codexThreadId,
    reasoningByItem: new Map(),
    messageByItem: new Map(),
    promptTokens: 0,
    completionTokens: 0,
    cachedInputTokens: 0,
  };
}

function diffText(store: Map<string, string>, itemId: string, fullText: string): string {
  const prev = store.get(itemId) ?? '';
  store.set(itemId, fullText);
  if (fullText.startsWith(prev)) {
    return fullText.slice(prev.length);
  }
  return fullText;
}

function mapToolStart(item: ThreadItem): SSEEvent | null {
  if (item.type === 'command_execution') {
    return {
      type: 'tool_call',
      call_id: item.id,
      name: 'command_execution',
      arguments: { command: item.command },
    };
  }
  if (item.type === 'mcp_tool_call') {
    return {
      type: 'tool_call',
      call_id: item.id,
      name: `${item.server}.${item.tool}`,
      arguments:
        item.arguments && typeof item.arguments === 'object' && !Array.isArray(item.arguments)
          ? (item.arguments as Record<string, unknown>)
          : { value: item.arguments },
    };
  }
  if (item.type === 'web_search') {
    return {
      type: 'tool_call',
      call_id: item.call_id ?? item.id,
      name: 'web_search',
      arguments: { query: item.query },
    };
  }
  return null;
}

function mapToolDone(item: ThreadItem): SSEEvent | null {
  if (item.type === 'command_execution') {
    return {
      type: 'tool_result',
      call_id: item.id,
      name: 'command_execution',
      output: item.aggregated_output,
      is_error: item.status === 'failed',
    };
  }
  if (item.type === 'mcp_tool_call') {
    const output = item.error
      ? item.error.message
      : item.result
        ? JSON.stringify(item.result.structured_content ?? item.result.content)
        : '';
    return {
      type: 'tool_result',
      call_id: item.id,
      name: `${item.server}.${item.tool}`,
      output,
      is_error: item.status === 'failed',
    };
  }
  if (item.type === 'file_change') {
    return {
      type: 'tool_result',
      call_id: item.id,
      name: 'file_change',
      output: item.changes.map((c) => `${c.kind}: ${c.path}`).join('\n'),
      is_error: item.status === 'failed',
    };
  }
  return null;
}

export function mapCodexEventToSSE(event: ThreadEvent, state: MapperState): SSEEvent[] {
  if (event.type === 'thread.started') {
    state.codexThreadId = event.thread_id;
    return [];
  }

  if (event.type === 'turn.started') {
    return [{ type: 'status', stage: 'running', message: '正在执行回合…' }];
  }

  if (event.type === 'item.started') {
    const tool = mapToolStart(event.item);
    return tool ? [tool] : [];
  }

  if (event.type === 'item.updated' || event.type === 'item.completed') {
    const item = event.item;
    if (item.type === 'reasoning') {
      const delta = diffText(state.reasoningByItem, item.id, item.text);
      return delta ? [{ type: 'reasoning', content: delta }] : [];
    }
    if (item.type === 'agent_message') {
      const delta = diffText(state.messageByItem, item.id, item.text);
      return delta ? [{ type: 'delta', content: delta }] : [];
    }
    if (event.type === 'item.completed') {
      const toolDone = mapToolDone(item);
      return toolDone ? [toolDone] : [];
    }
    return [];
  }

  if (event.type === 'turn.completed') {
    state.promptTokens += event.usage.input_tokens;
    state.completionTokens += event.usage.output_tokens;
    state.cachedInputTokens += event.usage.cached_input_tokens;
    return [
      {
        type: 'done',
        turn_id: state.turnId,
        user_message_id: null,
        assistant_message_id: null,
        session_title: '',
        codex_thread_id: state.codexThreadId,
        usage: {
          prompt_tokens: state.promptTokens,
          completion_tokens: state.completionTokens,
          total_tokens: state.promptTokens + state.completionTokens,
          cached_input_tokens: state.cachedInputTokens,
        },
      },
    ];
  }

  if (event.type === 'turn.failed') {
    return [
      {
        type: 'error',
        code: ErrorCode.CODEX_TURN_FAILED,
        message: event.error.message,
        turn_id: state.turnId,
      },
    ];
  }

  return [
    {
      type: 'error',
      code: ErrorCode.CODEX_TURN_FAILED,
      message: event.message,
      turn_id: state.turnId,
    },
  ];
}
