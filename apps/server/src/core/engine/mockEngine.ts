import type { SSEEvent } from '@app/contracts';
import { ErrorCode } from '@app/contracts';
import type { AgentEngine, TurnInput } from './types.js';

function delay(ms: number, signal: AbortSignal): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal.aborted) {
      reject(new DOMException('Aborted', 'AbortError'));
      return;
    }
    const timer = setTimeout(() => {
      signal.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(timer);
      reject(new DOMException('Aborted', 'AbortError'));
    };
    signal.addEventListener('abort', onAbort, { once: true });
  });
}

export class MockAgentEngine implements AgentEngine {
  private readonly chunkDelayMs: number;

  constructor(chunkDelayMs = 15) {
    this.chunkDelayMs = chunkDelayMs;
  }

  async checkStatus() {
    return {
      available: true,
      version: 'mock-0.1.0',
      authenticated: true,
      account_type: 'mock',
      plan_type: 'local',
      models: ['mock-default', 'mock-reasoning'],
      error: null,
    };
  }

  async *runTurn(input: TurnInput, signal: AbortSignal): AsyncIterable<SSEEvent> {
    const prompt = input.prompt.trim();
    yield { type: 'status', stage: 'starting', message: 'Mock 引擎正在响应...' };

    if (prompt.startsWith('/mock-reasoning')) {
      yield* this.runReasoningScenario(input, signal);
      return;
    }
    if (prompt.startsWith('/mock-tools')) {
      yield* this.runToolsScenario(input, signal);
      return;
    }
    if (prompt.startsWith('/mock-canvas')) {
      yield* this.runCanvasScenario(input, signal);
      return;
    }
    if (prompt.startsWith('/mock-error')) {
      yield* this.runErrorScenario(input, signal);
      return;
    }
    yield* this.runDefaultScenario(input, signal);
  }

  private async *runReasoningScenario(
    input: TurnInput,
    signal: AbortSignal,
  ): AsyncIterable<SSEEvent> {
    const reasoningChunks = [
      '先拆解用户需求：',
      '展示可折叠思考链、',
      'Markdown 表格与代码块。',
    ];
    for (const chunk of reasoningChunks) {
      await delay(this.chunkDelayMs, signal);
      yield { type: 'reasoning', content: chunk };
    }

    const answer = [
      '### 思考完成\n\n',
      '| 模块 | 职责 | 状态 |\n',
      '| :--- | :--- | :--- |\n',
      '| `core/engine` | Codex / Mock 防腐层 | ✅ |\n',
      '| `core/context` | 前缀稳定上下文管线 | ✅ |\n\n',
      '```ts\nexport const hello = (name: string) => `Hi, ${name}`;\n```\n',
    ].join('');

    for (const chunk of chunkText(answer, 24)) {
      await delay(this.chunkDelayMs, signal);
      yield { type: 'delta', content: chunk };
    }
    yield this.buildDone(input, 'thr_mock_reasoning');
  }

  private async *runToolsScenario(
    input: TurnInput,
    signal: AbortSignal,
  ): AsyncIterable<SSEEvent> {
    yield {
      type: 'tool_call',
      call_id: 'call_mock_1',
      name: 'workspace.list_files',
      arguments: { path: '.' },
    };
    await delay(this.chunkDelayMs, signal);
    yield {
      type: 'tool_result',
      call_id: 'call_mock_1',
      name: 'workspace.list_files',
      output: 'AGENTS.md\npackage.json\napps/\npackages/',
      is_error: false,
    };

    yield {
      type: 'tool_call',
      call_id: 'call_mock_2',
      name: 'memory.search',
      arguments: { query: 'architecture' },
    };
    await delay(this.chunkDelayMs, signal);
    yield {
      type: 'tool_result',
      call_id: 'call_mock_2',
      name: 'memory.search',
      output: 'Found 1 note: Pure TS microkernel + vertical slices.',
      is_error: false,
    };

    yield { type: 'delta', content: '已完成两步工具调用，结果已折叠展示在上方卡片中。' };
    yield this.buildDone(input, 'thr_mock_tools');
  }

  private async *runCanvasScenario(
    input: TurnInput,
    signal: AbortSignal,
  ): AsyncIterable<SSEEvent> {
    await delay(this.chunkDelayMs, signal);
    yield {
      type: 'canvas_patch',
      artifact_id: 'art_mock_readme',
      title: 'Greeting Helper',
      language: 'typescript',
      operation: 'create',
      content: 'export function greet(name: string): string {\n  return `Hello, ${name}!`;\n}\n',
    };
    yield {
      type: 'delta',
      content: '已创建右侧 Canvas 预览产物 **Greeting Helper**，点击消息中的产物卡片即可查看。',
    };
    yield this.buildDone(input, 'thr_mock_canvas');
  }

  private async *runErrorScenario(
    input: TurnInput,
    signal: AbortSignal,
  ): AsyncIterable<SSEEvent> {
    await delay(this.chunkDelayMs, signal);
    yield { type: 'delta', content: '正在生成前半段内容...' };
    await delay(this.chunkDelayMs, signal);
    yield {
      type: 'error',
      code: ErrorCode.CODEX_TURN_FAILED,
      message: 'Mock 模拟中途断流失败',
      turn_id: input.turnId,
    };
  }

  private async *runDefaultScenario(
    input: TurnInput,
    signal: AbortSignal,
  ): AsyncIterable<SSEEvent> {
    const historyNote = input.historyForNewThread
      ? '（已从分支历史恢复上下文）'
      : '';
    const reply = `收到你的消息：「${input.prompt}」${historyNote}。这是来自 MockAgentEngine 的确定性流式回复，用于快速验证对话、中断、分支与持久化闭环。`;
    for (const chunk of chunkText(reply, 12)) {
      await delay(this.chunkDelayMs, signal);
      yield { type: 'delta', content: chunk };
    }
    yield this.buildDone(input, input.codexThreadId ?? `thr_mock_${input.sessionId}`);
  }

  private buildDone(input: TurnInput, threadId: string): SSEEvent {
    return {
      type: 'done',
      turn_id: input.turnId,
      user_message_id: null,
      assistant_message_id: null,
      session_title: '',
      codex_thread_id: threadId,
      usage: {
        prompt_tokens: Math.max(1, input.prompt.length),
        completion_tokens: 42,
        total_tokens: Math.max(1, input.prompt.length) + 42,
      },
    };
  }
}

function chunkText(text: string, size: number): string[] {
  const chunks: string[] = [];
  for (let i = 0; i < text.length; i += size) {
    chunks.push(text.slice(i, i + size));
  }
  return chunks;
}
