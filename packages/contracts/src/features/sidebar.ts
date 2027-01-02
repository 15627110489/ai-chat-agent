import { z } from 'zod';

export const SidebarModeSchema = z.enum(['chatgpt', 'codex']);
export type SidebarMode = z.infer<typeof SidebarModeSchema>;

export const SessionTimeGroupSchema = z.enum([
  'today',
  'yesterday',
  'previous_7_days',
  'previous_30_days',
  'older',
]);
export type SessionTimeGroup = z.infer<typeof SessionTimeGroupSchema>;
