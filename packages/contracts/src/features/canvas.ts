import { z } from 'zod';

export const CanvasViewModeSchema = z.enum(['preview', 'edit', 'diff']);
export type CanvasViewMode = z.infer<typeof CanvasViewModeSchema>;

export const CanvasDocumentSchema = z.object({
  artifact_id: z.string(),
  title: z.string(),
  language: z.string(),
  content: z.string(),
  original_content: z.string(),
  operation: z.enum(['create', 'replace', 'patch']),
});
export type CanvasDocument = z.infer<typeof CanvasDocumentSchema>;
