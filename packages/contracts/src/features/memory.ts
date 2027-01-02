import { z } from 'zod';

export const MemoryCategorySchema = z.enum(['preference', 'fact', 'constraint', 'workflow']);
export type MemoryCategory = z.infer<typeof MemoryCategorySchema>;

export const MemoryCreateSchema = z.object({
  content: z.string().trim().min(1).max(2000),
  category: MemoryCategorySchema.default('preference'),
  project_id: z.string().min(1).nullable().optional(),
  is_pinned: z.boolean().default(true),
});
export type MemoryCreate = z.infer<typeof MemoryCreateSchema>;

export const MemoryUpdateSchema = z.object({
  content: z.string().trim().min(1).max(2000).optional(),
  category: MemoryCategorySchema.optional(),
  project_id: z.string().min(1).nullable().optional(),
  is_pinned: z.boolean().optional(),
});
export type MemoryUpdate = z.infer<typeof MemoryUpdateSchema>;

export const MemorySchema = z.object({
  id: z.string().min(1),
  content: z.string().min(1),
  category: MemoryCategorySchema,
  project_id: z.string().nullable(),
  is_pinned: z.boolean(),
  created_at: z.string(),
  updated_at: z.string(),
});
export type Memory = z.infer<typeof MemorySchema>;
