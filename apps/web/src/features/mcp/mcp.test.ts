import { describe, expect, it } from 'vitest';
import { classifyToolRisk, parseKeyValueLines } from './logic';
import { useMcpStore } from './store';

describe('mcp feature helpers and approval store', () => {
  it('classifies tool risk levels deterministically', () => {
    expect(classifyToolRisk('workspace.list_files')).toBe('low');
    expect(classifyToolRisk('config.update_entry')).toBe('medium');
    expect(classifyToolRisk('shell.exec_delete')).toBe('high');
  });

  it('parses KEY=VALUE lines cleanly', () => {
    expect(parseKeyValueLines('TOKEN=abc=123\n\ninvalid\nMODE=prod')).toEqual({
      TOKEN: 'abc=123',
      MODE: 'prod',
    });
  });

  it('tracks tool approval decisions in store', () => {
    useMcpStore.getState().setToolApproval('call_1', 'approved');
    useMcpStore.getState().setToolApproval('call_2', 'rejected');
    expect(useMcpStore.getState().approvals.call_1).toBe('approved');
    expect(useMcpStore.getState().approvals.call_2).toBe('rejected');
  });
});
