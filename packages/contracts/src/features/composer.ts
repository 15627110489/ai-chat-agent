import { z } from 'zod';

export const ReasoningTierSchema = z.enum([
  'instant',
  'medium',
  'high',
  'extra_high',
  'pro',
]);
export type ReasoningTier = z.infer<typeof ReasoningTierSchema>;

export const ComposerPreferencesSchema = z.object({
  reasoning_tier: ReasoningTierSchema.default('instant'),
  temporary_chat: z.boolean().default(false),
});
export type ComposerPreferences = z.infer<typeof ComposerPreferencesSchema>;
