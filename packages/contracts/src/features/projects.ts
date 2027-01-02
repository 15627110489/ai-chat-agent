import { z } from 'zod';

export const ProjectCreateSchema = z.object({
  name: z.string().trim().min(1).max(80),
  description: z.string().max(400).default(''),
  workspace_path: z.string().max(500).default(''),
  system_prompt: z.string().max(8000).default(''),
});

export type ProjectCreate = z.infer<typeof ProjectCreateSchema>;

export const ProjectUpdateSchema = z.object({
  name: z.string().trim().min(1).max(80).optional(),
  description: z.string().max(400).optional(),
  workspace_path: z.string().max(500).optional(),
  system_prompt: z.string().max(8000).optional(),
});

export type ProjectUpdate = z.infer<typeof ProjectUpdateSchema>;

export const ProjectSchema = z.object({
  id: z.string().min(1),
  name: z.string().min(1),
  description: z.string(),
  workspace_path: z.string(),
  system_prompt: z.string(),
  created_at: z.string(),
  updated_at: z.string(),
});

export type Project = z.infer<typeof ProjectSchema>;

export const WorkspaceFileEntrySchema = z.object({
  name: z.string().min(1),
  path: z.string(),
  is_directory: z.boolean(),
  size_bytes: z.number().int().nonnegative(),
});

export type WorkspaceFileEntry = z.infer<typeof WorkspaceFileEntrySchema>;

export const WorkspaceFilesResponseSchema = z.object({
  project_id: z.string().min(1),
  sub_path: z.string(),
  workspace_path: z.string(),
  entries: z.array(WorkspaceFileEntrySchema),
});

export type WorkspaceFilesResponse = z.infer<typeof WorkspaceFilesResponseSchema>;
