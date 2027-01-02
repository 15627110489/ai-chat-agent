import type { Project, ProjectCreate, ProjectUpdate, WorkspaceFileEntry } from '@app/contracts';
import { create } from 'zustand';
import { projectsApi } from './api';

interface ProjectsState {
  projects: Project[];
  activeProjectId: string | null;
  modalOpen: boolean;
  filesPath: string;
  files: WorkspaceFileEntry[];
  workspacePath: string;
  loadingFiles: boolean;
  error: string | null;
  setModalOpen: (open: boolean) => void;
  setActiveProjectId: (id: string | null) => void;
  loadProjects: () => Promise<Project[]>;
  createProject: (input: ProjectCreate) => Promise<Project>;
  updateProject: (id: string, input: ProjectUpdate) => Promise<Project>;
  deleteProject: (id: string) => Promise<void>;
  loadFiles: (projectId: string, subPath?: string) => Promise<void>;
}

export function getParentSubPath(subPath: string): string {
  const cleaned = subPath.replace(/\/+$/, '');
  const idx = cleaned.lastIndexOf('/');
  return idx <= 0 ? '' : cleaned.slice(0, idx);
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export const useProjectsStore = create<ProjectsState>((set, get) => ({
  projects: [],
  activeProjectId: null,
  modalOpen: false,
  filesPath: '',
  files: [],
  workspacePath: '',
  loadingFiles: false,
  error: null,

  setModalOpen: (open) => set({ modalOpen: open, error: null }),
  setActiveProjectId: (id) =>
    set({
      activeProjectId: id,
      filesPath: '',
      files: [],
      workspacePath: '',
      error: null,
    }),

  loadProjects: async () => {
    const list = await projectsApi.list();
    set({ projects: list });
    return list;
  },

  createProject: async (input) => {
    const created = await projectsApi.create(input);
    const list = [created, ...get().projects];
    set({ projects: list, activeProjectId: created.id });
    return created;
  },

  updateProject: async (id, input) => {
    const updated = await projectsApi.update(id, input);
    set({
      projects: get().projects.map((p) => (p.id === id ? updated : p)),
    });
    return updated;
  },

  deleteProject: async (id) => {
    await projectsApi.remove(id);
    const next = get().projects.filter((p) => p.id !== id);
    set({
      projects: next,
      activeProjectId: get().activeProjectId === id ? null : get().activeProjectId,
    });
  },

  loadFiles: async (projectId, subPath = '') => {
    set({ loadingFiles: true, error: null });
    try {
      const res = await projectsApi.listFiles(projectId, subPath);
      set({
        filesPath: res.sub_path,
        files: res.entries,
        workspacePath: res.workspace_path,
        loadingFiles: false,
      });
    } catch (error) {
      set({
        loadingFiles: false,
        files: [],
        error: error instanceof Error ? error.message : '读取工作区文件失败',
      });
    }
  },
}));
