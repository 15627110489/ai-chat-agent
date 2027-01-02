import { z } from 'zod';

export const ScrollLockStatusSchema = z.enum(['locked', 'unlocked']);
export type ScrollLockStatus = z.infer<typeof ScrollLockStatusSchema>;

export const ReasoningTimingSchema = z.object({
  started_at_ms: z.number().nonnegative(),
  elapsed_ms: z.number().nonnegative(),
  is_thinking: z.boolean(),
});
export type ReasoningTiming = z.infer<typeof ReasoningTimingSchema>;
