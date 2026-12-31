export type ProviderType =
  | 'openai'
  | 'anthropic'
  | 'gemini'
  | 'ollama'
  | 'openai_compatible'
  | 'codex_sdk';

export interface CodexStatus {
  available: boolean;
  binary_path: string;
  version: string;
  authenticated: boolean;
  account_type: string;
  plan_type: string;
  models: string[];
  error: string | null;
}

export interface Provider {
  id: string;
  name: string;
  provider_type: ProviderType;
  base_url: string;
  api_key: string;
  has_api_key: boolean;
  models: string[];
  supports_tools: boolean;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProviderPayload {
  name: string;
  provider_type: ProviderType;
  base_url: string;
  api_key?: string;
  models: string[];
  supports_tools: boolean;
  is_enabled: boolean;
}

export interface ProviderTestResult {
  ok: boolean;
  latency_ms: number;
  model: string;
  error: string | null;
}

export interface Project {
  id: string;
  name: string;
  description: string;
  system_prompt: string;
  workspace_path?: string;
  color?: string;
  created_at: string;
  updated_at: string;
}

export interface ProjectPayload {
  name: string;
  description: string;
  system_prompt: string;
  workspace_path?: string;
  color?: string;
}

export interface Preset {
  id: string;
  name: string;
  description: string;
  system_prompt: string;
  default_temperature: number;
  provider_id?: string | null;
  model?: string | null;
  starter_prompts: string[];
  enabled_tools: string[];
  created_at: string;
  updated_at: string;
}

export interface PresetPayload {
  name: string;
  description: string;
  system_prompt: string;
  default_temperature: number;
  provider_id?: string | null;
  model?: string | null;
  starter_prompts?: string[];
  enabled_tools?: string[];
}

export interface Attachment {
  id: string;
  session_id?: string | null;
  project_id?: string | null;
  preset_id?: string | null;
  filename: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  extracted_text?: string;
  is_image: boolean;
  created_at?: string;
}

export interface ToolCallRecord {
  call_id: string;
  name: string;
  arguments: Record<string, unknown>;
  output?: string;
  pending?: boolean;
  requires_confirmation?: boolean;
}

export interface MessageUsage {
  prompt_tokens?: number;
  completion_tokens?: number;
  total_tokens?: number;
  duration_ms?: number;
}

export type MessageRole = 'user' | 'assistant' | 'system';

export interface Message {
  id: string;
  session_id: string;
  parent_id?: string | null;
  role: MessageRole;
  content: string;
  reasoning_content?: string | null;
  provider_id?: string | null;
  model?: string | null;
  attachments?: Attachment[];
  tool_calls?: ToolCallRecord[];
  usage?: MessageUsage;
  created_at: string;
}

export interface GoalItem {
  id: string;
  title: string;
  status: 'pending' | 'in_progress' | 'done';
}

export interface FileTreeNode {
  name: string;
  path: string;
  type: 'dir' | 'file';
  children?: FileTreeNode[];
}

export interface SessionSummary {
  id: string;
  title: string;
  provider_id: string | null;
  model: string | null;
  system_prompt: string;
  temperature: number;
  project_id?: string | null;
  is_pinned: boolean;
  is_archived: boolean;
  active_leaf_id?: string | null;
  compacted_summary?: string;
  goals?: GoalItem[];
  codex_thread_id?: string | null;
  message_count?: number;
  created_at: string;
  updated_at: string;
}

export interface SessionDetail extends SessionSummary {
  messages: Message[];
}

export interface ChatRequestPayload {
  content?: string | null;
  provider_id?: string | null;
  model?: string | null;
  temperature?: number | null;
  truncate_from_message_id?: string | null;
  parent_message_id?: string | null;
  branch_mode?: boolean;
  attachment_ids?: string[];
  enabled_tools?: string[];
  preset_id?: string | null;
  is_temporary?: boolean;
  approval_mode?: 'ask' | 'auto' | 'read_only';
  reasoning_effort?: 'low' | 'medium' | 'high';
  study_mode?: boolean;
  canvas_mode?: boolean;
  think_longer?: boolean;
}

export interface LibraryItem {
  id: string;
  session_id?: string | null;
  project_id?: string | null;
  session_title: string;
  filename: string;
  mime_type: string;
  size_bytes: number;
  url: string;
  created_at: string;
}

export interface SearchHit {
  session_id: string;
  title: string;
  snippet: string;
  role: string;
  updated_at: string;
}

export interface Memory {
  id: string;
  content: string;
  category: string;
  project_id?: string | null;
  source_session_id?: string | null;
  is_enabled: boolean;
  created_at: string;
  updated_at: string;
}

export interface ProjectContextInfo {
  project_id: string;
  workspace_path: string;
  workspace_exists: boolean;
  instructions: { name: string; relative_path: string; bytes: number; truncated: boolean }[];
  skills: { name: string; description: string; relative_path: string }[];
}

export interface ReviewFile {
  path: string;
  status: string;
  staged: boolean;
  additions?: number;
  deletions?: number;
  binary?: boolean;
}

export interface GitScopeSummary {
  files: ReviewFile[];
  diff: string;
  truncated: boolean;
}

export interface ProjectGitSummary {
  scopes?: {
    all?: GitScopeSummary;
    staged: GitScopeSummary;
    unstaged: GitScopeSummary;
  };
  is_git_repo: boolean;
  branch?: string;
  remote_url?: string;
  files?: ReviewFile[];
  total_changes?: number;
  total_additions?: number;
  total_deletions?: number;
  diff?: string;
  recent_commits?: string[];
  error?: string;
}

export interface HookConfig {
  id: string;
  name: string;
  event: 'PreToolUse' | 'PostToolUse' | 'Stop' | 'UserPromptSubmit' | 'SessionStart' | 'PreCompact';
  matcher: string;
  command: string;
  enabled: boolean;
  timeout_sec: number;
}

export interface Automation {
  id: string;
  name: string;
  prompt: string;
  project_id?: string | null;
  provider_id?: string | null;
  model?: string | null;
  interval_minutes: number;
  enabled: boolean;
  last_run_at?: string | null;
  last_session_id?: string | null;
  last_status: string;
  created_at: string;
  updated_at: string;
}

export type PluginType = 'openapi' | 'mcp_stdio' | 'mcp_sse' | 'local_python';

export interface Plugin {
  id: string;
  name: string;
  plugin_type: PluginType;
  description: string;
  config: Record<string, unknown>;
  is_enabled: boolean;
  requires_confirmation: boolean;
  created_at: string;
  updated_at: string;
}

export interface PluginPayload {
  name: string;
  plugin_type: PluginType;
  description: string;
  config: Record<string, unknown>;
  is_enabled: boolean;
  requires_confirmation: boolean;
}

export interface UsageStats {
  session_count: number;
  assistant_messages: number;
  prompt_tokens: number;
  completion_tokens: number;
  total_tokens: number;
  by_model: Record<
    string,
    { messages: number; prompt_tokens: number; completion_tokens: number; total_tokens: number }
  >;
}

export interface CanvasArtifact {
  title: string;
  language: string;
  code: string;
  filePath?: string;
  projectId?: string;
}

export interface CitationSource {
  title: string;
  url: string;
  snippet?: string;
}

export interface BrowserPageData {
  ok: boolean;
  url: string;
  final_url: string;
  title: string;
  status_code: number;
  content_type: string;
  frameable: boolean;
  favicon_url: string;
  reader_html: string;
  text_excerpt: string;
  error?: string;
}

export type RightPanelTab =
  | { id: string; kind: 'new_tab'; title: string }
  | { id: string; kind: 'browser'; title: string; url: string }
  | { id: string; kind: 'terminal'; title: string }
  | { id: string; kind: 'output'; title: string; artifact: CanvasArtifact }
  | { id: string; kind: 'sources'; title: string; sources: CitationSource[] }
  | { id: string; kind: 'changes'; title: string }
  | { id: string; kind: 'files'; title: string };

export type SSEEvent =
  | { type: 'reasoning'; content: string }
  | { type: 'delta'; content: string }
  | { type: 'hook_event'; event: string; results: Record<string, unknown>[] }
  | {
      type: 'tool_call';
      call_id: string;
      name: string;
      arguments: Record<string, unknown>;
      requires_confirmation?: boolean;
    }
  | {
      type: 'tool_confirm_required';
      call_id: string;
      name: string;
      arguments: Record<string, unknown>;
    }
  | { type: 'tool_result'; call_id: string; name: string; output: string }
  | {
      type: 'done';
      user_message_id: string | null;
      assistant_message_id: string | null;
      session_title: string;
      usage?: MessageUsage;
    }
  | { type: 'error'; message: string };
