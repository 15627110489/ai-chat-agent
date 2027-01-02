import { z } from 'zod';

export const McpTransportSchema = z.enum(['stdio', 'http']);
export type McpTransport = z.infer<typeof McpTransportSchema>;

const StringRecordSchema = z.record(z.string(), z.string());

export const McpServerCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  transport: McpTransportSchema.default('stdio'),
  command: z.string().max(300).default(''),
  args: z.array(z.string()).default([]),
  url: z.string().max(500).default(''),
  headers: StringRecordSchema.default({}),
  env: StringRecordSchema.default({}),
  is_enabled: z.boolean().default(true),
});
export type McpServerCreate = z.infer<typeof McpServerCreateSchema>;

export const McpServerUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  transport: McpTransportSchema.optional(),
  command: z.string().max(300).optional(),
  args: z.array(z.string()).optional(),
  url: z.string().max(500).optional(),
  headers: StringRecordSchema.optional(),
  env: StringRecordSchema.optional(),
  is_enabled: z.boolean().optional(),
});
export type McpServerUpdate = z.infer<typeof McpServerUpdateSchema>;

export const McpServerSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  transport: McpTransportSchema,
  command: z.string(),
  args: z.array(z.string()),
  url: z.string(),
  headers: StringRecordSchema,
  env: StringRecordSchema,
  is_enabled: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type McpServer = z.infer<typeof McpServerSchema>;

export const McpProbeResultSchema = z.object({
  ok: z.boolean(),
  transport: McpTransportSchema,
  latency_ms: z.number().nonnegative(),
  message: z.string(),
});
export type McpProbeResult = z.infer<typeof McpProbeResultSchema>;

export const ToolRiskLevelSchema = z.enum(['low', 'medium', 'high']);
export type ToolRiskLevel = z.infer<typeof ToolRiskLevelSchema>;

export const ToolApprovalDecisionSchema = z.enum(['pending', 'approved', 'rejected']);
export type ToolApprovalDecision = z.infer<typeof ToolApprovalDecisionSchema>;
