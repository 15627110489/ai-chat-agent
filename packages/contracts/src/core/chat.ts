import { z } from 'zod';
import { MessageSchema } from './message.js';

export const SandboxModeSchema = z.enum(['read_only', 'workspace_write', 'danger_full_access']);
export type SandboxMode = z.infer<typeof SandboxModeSchema>;

export const ReasoningEffortSchema = z.enum(['low', 'medium', 'high']);
export type ReasoningEffort = z.infer<typeof ReasoningEffortSchema>;

export const ProviderCreateSchema = z.object({
  name: z.string().trim().min(1).max(100),
  provider_type: z.literal('codex_sdk').default('codex_sdk'),
  base_url: z.string().trim().default(''),
  api_key: z.string().trim().default(''),
  models: z.array(z.string().trim().min(1)).default([]),
  is_default: z.boolean().default(false),
  is_enabled: z.boolean().default(true),
});

export type ProviderCreate = z.infer<typeof ProviderCreateSchema>;

export const ProviderUpdateSchema = ProviderCreateSchema.partial();
export type ProviderUpdate = z.infer<typeof ProviderUpdateSchema>;

export const ProviderSchema = z.object({
  id: z.string(),
  name: z.string(),
  provider_type: z.literal('codex_sdk'),
  base_url: z.string(),
  api_key: z.string(), // 始终返回脱敏值或 env:VAR
  has_api_key: z.boolean(),
  models: z.array(z.string()),
  is_default: z.boolean(),
  is_enabled: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type Provider = z.infer<typeof ProviderSchema>;

export const ProviderModelOptionSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  provider_id: z.string().nullable(),
  provider_name: z.string(),
});
export type ProviderModelOption = z.infer<typeof ProviderModelOptionSchema>;

export const ProviderModelsResponseSchema = z.object({
  default_model: z.string().nullable(),
  models: z.array(ProviderModelOptionSchema),
});
export type ProviderModelsResponse = z.infer<typeof ProviderModelsResponseSchema>;

export const CodexStatusSchema = z.object({
  available: z.boolean(),
  version: z.string().default(''),
  authenticated: z.boolean().default(false),
  account_type: z.string().default('none'),
  plan_type: z.string().default(''),
  models: z.array(z.string()).default([]),
  error: z.string().nullable().default(null),
});

export type CodexStatus = z.infer<typeof CodexStatusSchema>;

export const SessionCreateSchema = z.object({
  title: z.string().trim().min(1).max(200).default('新对话'),
  project_id: z.string().nullable().optional(),
  provider_id: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  system_prompt: z.string().default(''),
  sandbox_mode: SandboxModeSchema.default('read_only'),
  reasoning_effort: ReasoningEffortSchema.default('low'),
});

export type SessionCreate = z.infer<typeof SessionCreateSchema>;

export const SessionUpdateSchema = z.object({
  title: z.string().trim().min(1).max(200).optional(),
  project_id: z.string().nullable().optional(),
  provider_id: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  system_prompt: z.string().optional(),
  sandbox_mode: SandboxModeSchema.optional(),
  reasoning_effort: ReasoningEffortSchema.optional(),
  active_leaf_id: z.string().nullable().optional(),
  is_pinned: z.boolean().optional(),
  is_archived: z.boolean().optional(),
});

export type SessionUpdate = z.infer<typeof SessionUpdateSchema>;

export const SessionSummarySchema = z.object({
  id: z.string(),
  title: z.string(),
  project_id: z.string().nullable(),
  provider_id: z.string().nullable(),
  model: z.string().nullable(),
  system_prompt: z.string(),
  sandbox_mode: SandboxModeSchema,
  reasoning_effort: ReasoningEffortSchema,
  active_leaf_id: z.string().nullable(),
  codex_thread_id: z.string().nullable(),
  compacted_summary: z.string().default(''),
  is_pinned: z.boolean(),
  is_archived: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type SessionSummary = z.infer<typeof SessionSummarySchema>;

export const SessionDetailSchema = SessionSummarySchema.extend({
  messages: z.array(MessageSchema),
});

export type SessionDetail = z.infer<typeof SessionDetailSchema>;

export const ChatRequestSchema = z.object({
  content: z.string().nullable().optional(),
  provider_id: z.string().nullable().optional(),
  model: z.string().nullable().optional(),
  parent_message_id: z.string().nullable().optional(),
  branch_mode: z.boolean().default(false),
  attachment_ids: z.array(z.string()).default([]),
  sandbox_mode: SandboxModeSchema.optional(),
  reasoning_effort: ReasoningEffortSchema.optional(),
  active_skills: z.array(z.string()).default([]),
  study_mode: z.boolean().default(false),
  canvas_mode: z.boolean().default(false),
  think_longer: z.boolean().default(false),
});

export type ChatRequest = z.infer<typeof ChatRequestSchema>;

export const AttachmentSchema = z.object({
  id: z.string(),
  session_id: z.string().nullable().optional(),
  project_id: z.string().nullable().optional(),
  filename: z.string(),
  mime_type: z.string(),
  size_bytes: z.number().int().nonnegative(),
  url: z.string(),
  extracted_text: z.string().default(''),
  is_image: z.boolean(),
  created_at: z.string(),
});

export type Attachment = z.infer<typeof AttachmentSchema>;
