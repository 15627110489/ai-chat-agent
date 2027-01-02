import { z } from 'zod';

export const SlashToolIdSchema = z.enum(['search', 'deep_research', 'image', 'plan']);
export type SlashToolId = z.infer<typeof SlashToolIdSchema>;

export const SlashToolItemSchema = z.object({
  id: SlashToolIdSchema,
  command: z.string(),
  label: z.string(),
  description: z.string(),
});
export type SlashToolItem = z.infer<typeof SlashToolItemSchema>;
