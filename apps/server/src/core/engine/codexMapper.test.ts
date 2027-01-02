import { ErrorCode } from '@app/contracts';
import { describe, expect, it } from 'vitest';
import { mapSandboxMode } from './codexEngine.js';
import { createMapperState, mapCodexEventToSSE } from './codexMapper.js';

describe('mapCodexEventToSSE', () => {
  it('computes incremental text and reasoning deltas and captures thread id', () => {
    const state = createMapperState('turn_1', null);

    expect(
      mapCodexEventToSSE({ type: 'thread.started', thread_id: 'thr_abc' }, state),
    ).toEqual([]);
    expect(state.codexThreadId).toBe('thr_abc');

    expect(
      mapCodexEventToSSE(
        { type: 'item.updated', item: { id: 'r1', type: 'reasoning', text: 'Step 1' } },
        state,
      ),
    ).toEqual([{ type: 'reasoning', content: 'Step 1' }]);

    expect(
      mapCodexEventToSSE(
        { type: 'item.completed', item: { id: 'r1', type: 'reasoning', text: 'Step 1 Done' } },
        state,
      ),
    ).toEqual([{ type: 'reasoning', content: ' Done' }]);

    expect(
      mapCodexEventToSSE(
        { type: 'item.updated', item: { id: 'm1', type: 'agent_message', text: 'Hello' } },
        state,
      ),
    ).toEqual([{ type: 'delta', content: 'Hello' }]);

    expect(
      mapCodexEventToSSE(
        { type: 'item.completed', item: { id: 'm1', type: 'agent_message', text: 'Hello World' } },
        state,
      ),
    ).toEqual([{ type: 'delta', content: ' World' }]);
  });

  it('maps command tool lifecycle and turn failure events', () => {
    const state = createMapperState('turn_2', 'thr_2');

    expect(
      mapCodexEventToSSE(
        {
          type: 'item.started',
          item: {
            id: 'cmd_1',
            type: 'command_execution',
            command: 'ls',
            aggregated_output: '',
            status: 'in_progress',
          },
        },
        state,
      ),
    ).toEqual([
      {
        type: 'tool_call',
        call_id: 'cmd_1',
        name: 'command_execution',
        arguments: { command: 'ls' },
      },
    ]);

    expect(
      mapCodexEventToSSE(
        {
          type: 'item.completed',
          item: {
            id: 'cmd_1',
            type: 'command_execution',
            command: 'ls',
            aggregated_output: 'ok',
            status: 'completed',
          },
        },
        state,
      ),
    ).toEqual([
      {
        type: 'tool_result',
        call_id: 'cmd_1',
        name: 'command_execution',
        output: 'ok',
        is_error: false,
      },
    ]);

    expect(
      mapCodexEventToSSE({ type: 'turn.failed', error: { message: 'boom' } }, state),
    ).toEqual([
      {
        type: 'error',
        code: ErrorCode.CODEX_TURN_FAILED,
        message: 'boom',
        turn_id: 'turn_2',
      },
    ]);
  });

  it('maps all three SandboxMode values to Codex SDK sandboxMode options', () => {
    expect(mapSandboxMode('read_only')).toBe('read-only');
    expect(mapSandboxMode('workspace_write')).toBe('workspace-write');
    expect(mapSandboxMode('danger_full_access')).toBe('danger-full-access');
  });
});
