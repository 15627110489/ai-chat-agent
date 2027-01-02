import { execFile } from 'node:child_process';
import { promisify } from 'node:util';
import type { CodexStatus, SSEEvent } from '@app/contracts';
import { Codex, type CodexOptions, type ThreadOptions, type UserInput } from '@openai/codex-sdk';
import { createMapperState, mapCodexEventToSSE } from './codexMapper.js';
import type { AgentEngine, TurnInput } from './types.js';

const execFileAsync = promisify(execFile);

function buildCodexOptions(input: TurnInput): CodexOptions {
  const config: Record<string, string | number | boolean | Record<string, unknown>> = {};
  const env: Record<string, string> = {};
  for (const [key, value] of Object.entries(process.env)) {
    if (value !== undefined) {
      env[key] = value;
    }
  }

  if (input.developerInstructions.trim()) {
    config.developer_instructions = input.developerInstructions.trim();
  }

  if (input.mcpServers.length > 0) {
    const mcpServers: Record<string, Record<string, unknown>> = {};
    for (const server of input.mcpServers) {
      if (server.transport === 'stdio' && server.command) {
        mcpServers[server.id] = {
          command: server.command,
          ...(server.args ? { args: server.args } : {}),
          ...(server.env ? { env: server.env } : {}),
        };
      } else if (server.transport === 'http' && server.url) {
        mcpServers[server.id] = {
          url: server.url,
          ...(server.headers ? { http_headers: server.headers } : {}),
        };
      }
    }
    if (Object.keys(mcpServers).length > 0) {
      config.mcp_servers = mcpServers;
    }
  }

  const configOverrides: string[] = [];
  if (input.providerConfig && input.providerConfig.baseUrl.trim()) {
    if (input.providerConfig.apiKey) {
      env.CODEX_CUSTOM_API_KEY = input.providerConfig.apiKey;
      env.OPENAI_API_KEY = input.providerConfig.apiKey;
    }
    configOverrides.push(
      'model_provider="custom"',
      'disable_response_storage=true',
      `model_providers.custom.name=${JSON.stringify(input.providerConfig.name || 'custom')}`,
      `model_providers.custom.base_url=${JSON.stringify(input.providerConfig.baseUrl.trim())}`,
      'model_providers.custom.wire_api="responses"',
      'model_providers.custom.requires_openai_auth=false',
      'model_providers.custom.env_key="CODEX_CUSTOM_API_KEY"',
    );
  }

  return {
    config: config as CodexOptions['config'],
    configOverrides: configOverrides.length > 0 ? configOverrides : undefined,
    env,
  };
}

export function mapSandboxMode(
  mode: TurnInput['sandboxMode'],
): 'read-only' | 'workspace-write' | 'danger-full-access' {
  if (mode === 'danger_full_access') {
    return 'danger-full-access';
  }
  if (mode === 'workspace_write') {
    return 'workspace-write';
  }
  return 'read-only';
}

function buildThreadOptions(input: TurnInput): ThreadOptions {
  return {
    model: input.model,
    sandboxMode: mapSandboxMode(input.sandboxMode),
    workingDirectory: input.workingDirectory,
    skipGitRepoCheck: true,
    modelReasoningEffort: input.reasoningEffort,
    approvalPolicy: 'never',
  };
}

function buildUserInput(input: TurnInput): UserInput[] {
  const parts: UserInput[] = [];
  const promptText = input.historyForNewThread
    ? `<conversation_history>\n${input.historyForNewThread}\n</conversation_history>\n\n${input.prompt}`
    : input.prompt;

  if (promptText.trim()) {
    parts.push({ type: 'text', text: promptText });
  }
  for (const imagePath of input.imagePaths) {
    parts.push({ type: 'local_image', path: imagePath });
  }
  return parts;
}

export class CodexSdkEngine implements AgentEngine {
  async checkStatus(): Promise<CodexStatus> {
    const command = process.platform === 'win32' ? 'codex.cmd' : 'codex';
    try {
      const { stdout } = await execFileAsync(command, ['--version'], {
        timeout: 4000,
        windowsHide: true,
      });
      const version = stdout.trim();
      let authenticated = false;
      let accountType = 'none';
      try {
        const loginRes = await execFileAsync(command, ['login', 'status'], {
          timeout: 4000,
          windowsHide: true,
        });
        const combined = `${loginRes.stdout}\n${loginRes.stderr}`;
        if (!/not logged in/i.test(combined)) {
          authenticated = true;
          if (/chatgpt/i.test(combined)) {
            accountType = 'chatgpt';
          } else if (/api/i.test(combined)) {
            accountType = 'api_key';
          } else {
            accountType = 'local_codex';
          }
        }
      } catch {
        authenticated = false;
        accountType = 'none';
      }
      return {
        available: true,
        version,
        authenticated,
        account_type: accountType,
        plan_type: '',
        models: [],
        error: null,
      };
    } catch (error: unknown) {
      return {
        available: false,
        version: '',
        authenticated: false,
        account_type: 'none',
        plan_type: '',
        models: [],
        error: error instanceof Error ? error.message : 'Unable to locate codex CLI',
      };
    }
  }

  async *runTurn(input: TurnInput, signal: AbortSignal): AsyncIterable<SSEEvent> {
    const codex = new Codex(buildCodexOptions(input));
    const threadOptions = buildThreadOptions(input);
    const thread =
      input.codexThreadId && !input.resetThread
        ? codex.resumeThread(input.codexThreadId, threadOptions)
        : codex.startThread(threadOptions);

    const state = createMapperState(input.turnId, input.codexThreadId);
    const { events } = await thread.runStreamed(buildUserInput(input), { signal });
    for await (const event of events) {
      for (const sse of mapCodexEventToSSE(event, state)) {
        yield sse;
      }
    }
  }
}
