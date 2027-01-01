import type { CodexStatus, ReasoningEffort, SandboxMode, SSEEvent } from '@app/contracts';

export interface EngineMcpServerConfig {
  id: string;
  transport: 'stdio' | 'http';
  command?: string;
  args?: string[];
  url?: string;
  headers?: Record<string, string>;
  env?: Record<string, string>;
}

export interface TurnInput {
  turnId: string;
  sessionId: string;
  codexThreadId: string | null;
  resetThread: boolean;
  prompt: string;
  imagePaths: string[];
  developerInstructions: string;
  historyForNewThread?: string;
  workingDirectory: string;
  model?: string;
  sandboxMode: SandboxMode;
  reasoningEffort: ReasoningEffort;
  providerConfig?: {
    name: string;
    baseUrl: string;
    apiKey: string;
  };
  mcpServers: EngineMcpServerConfig[];
}

export interface AgentEngine {
  runTurn(input: TurnInput, signal: AbortSignal): AsyncIterable<SSEEvent>;
  checkStatus(): Promise<CodexStatus>;
}
