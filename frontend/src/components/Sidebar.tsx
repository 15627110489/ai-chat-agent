import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  Archive,
  Check,
  ChevronDown,
  ChevronRight,
  Clock,
  Download,
  Folder,
  FolderInput,
  FolderOutput,
  FolderPlus,
  Image as ImageIcon,
  MoreHorizontal,
  PanelLeftClose,
  Pencil,
  Pin,
  Plug,
  Plus,
  Search,
  Settings,
  Sparkles,
  SquarePen,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type { Preset, Project, SessionSummary } from '../types';

interface SidebarProps {
  activeProjectViewId: string | null;
  libraryViewOpen?: boolean;
  onOpenLibrary?: () => void;
  onOpenProjectView: (projectId: string) => void;
  onQuickCreateProject: () => void;
  onSelectSession: (id: string) => void;
  onCreateSession: (projectId?: string | null) => void;
  onUsePreset: (preset: Preset) => void;
  onRenameSession: (id: string, title: string) => Promise<void>;
  onMoveSessionToProject: (sessionId: string, projectId: string | null) => Promise<void>;
  onTogglePin: (s: SessionSummary) => Promise<void>;
  onToggleArchive: (s: SessionSummary) => Promise<void>;
  onDeleteSession: (id: string) => Promise<void>;
}

const FOLDER_COLORS = ['default', 'blue', 'green', 'purple', 'orange', 'rose', 'amber'] as const;
const FOLDER_COLOR_CLS: Record<string, string> = {
  blue: 'text-blue-500',
  green: 'text-emerald-500',
  purple: 'text-purple-500',
  orange: 'text-orange-500',
  rose: 'text-rose-500',
  amber: 'text-amber-500',
  default: 'text-[var(--text-secondary)]',
};

export const Sidebar: React.FC<SidebarProps> = ({
  activeProjectViewId,
  libraryViewOpen = false,
  onOpenLibrary,
  onOpenProjectView,
  onQuickCreateProject,
  onSelectSession,
  onCreateSession,
  onRenameSession,
  onMoveSessionToProject,
  onTogglePin,
  onToggleArchive,
  onDeleteSession,
}) => {
  const {
    sidebarOpen, activeModal,
    setSidebarOpen,
    sessions,
    activeSession,
    providers,
    projects,
    showArchived,
    setShowArchived,
    setActiveModal,
    productMode,
    setProductMode,
    refreshProjects,
  } = useAppStore();

  const [collapsedProjects, setCollapsedProjects] = useState<Record<string, boolean>>({});
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [menuSessionId, setMenuSessionId] = useState<string | null>(null);
  const [menuFlipUp, setMenuFlipUp] = useState(false);

  const [modeMenuOpen, setModeMenuOpen] = useState(false);
  const [moreMenuOpen, setMoreMenuOpen] = useState(false);
  const [activityFilter, setActivityFilter] = useState(false);

  const [projMenuId, setProjMenuId] = useState<string | null>(null);
  const [dragOverProjId, setDragOverProjId] = useState<string | null>(null);

  const menuRef = useRef<HTMLDivElement>(null);
  const modeRef = useRef<HTMLDivElement>(null);
  const moreRef = useRef<HTMLDivElement>(null);
  const projMenuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) setMenuSessionId(null);
      if (modeRef.current && !modeRef.current.contains(e.target as Node)) setModeMenuOpen(false);
      if (moreRef.current && !moreRef.current.contains(e.target as Node)) setMoreMenuOpen(false);
      if (projMenuRef.current && !projMenuRef.current.contains(e.target as Node)) setProjMenuId(null);
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const visibleSessions = useMemo(
    () => (activityFilter ? sessions.filter((s) => s.is_pinned || !s.is_archived).slice(0, 12) : sessions),
    [sessions, activityFilter]
  );

  const pinnedSessions = useMemo(() => visibleSessions.filter((s) => s.is_pinned), [visibleSessions]);
  const projectSessionMap = useMemo(() => {
    const map: Record<string, SessionSummary[]> = {};
    for (const s of visibleSessions) {
      if (s.project_id) {
        (map[s.project_id] ||= []).push(s);
      }
    }
    return map;
  }, [visibleSessions]);
  const recentSessions = useMemo(
    () => visibleSessions.filter((s) => !s.is_pinned && !s.project_id),
    [visibleSessions]
  );

  const groupedRecents = useMemo(() => {
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const oneDay = 86_400_000;
    const buckets: { label: string; items: SessionSummary[] }[] = [
      { label: '今天', items: [] },
      { label: '昨天', items: [] },
      { label: '过去 7 天', items: [] },
      { label: '过去 30 天', items: [] },
      { label: '更早', items: [] },
    ];
    for (const s of recentSessions) {
      const ts = new Date(s.updated_at || s.created_at).getTime();
      if (Number.isNaN(ts) || ts >= startOfToday) {
        buckets[0].items.push(s);
      } else if (ts >= startOfToday - oneDay) {
        buckets[1].items.push(s);
      } else if (ts >= startOfToday - 7 * oneDay) {
        buckets[2].items.push(s);
      } else if (ts >= startOfToday - 30 * oneDay) {
        buckets[3].items.push(s);
      } else {
        buckets[4].items.push(s);
      }
    }
    return buckets.filter((b) => b.items.length > 0);
  }, [recentSessions]);

  const enabledProviderCount = providers.filter((p) => p.is_enabled).length;

  const commitEdit = async (id: string) => {
    const trimmed = editTitle.trim();
    setEditingId(null);
    if (trimmed) await onRenameSession(id, trimmed);
  };

  const handleRenameProject = async (p: Project) => {
    const next = window.prompt('重命名项目', p.name)?.trim();
    if (!next || next === p.name) return;
    await api.updateProject(p.id, { name: next });
    await refreshProjects();
  };

  const handleDeleteProject = async (p: Project) => {
    if (!window.confirm(`确认移除项目「${p.name}」？（不会删除本地代码文件）`)) return;
    await api.deleteProject(p.id);
    await refreshProjects();
  };

  const renderSessionRow = (s: SessionSummary, indented = false) => {
    const isActive = !activeProjectViewId && s.id === activeSession?.id;
    const isEditing = editingId === s.id;
    const isMenuOpen = menuSessionId === s.id;

    return (
      <div
        key={s.id}
        draggable={!isEditing}
        onDragStart={(e) => {
          e.dataTransfer.setData('text/plain', s.id);
          e.dataTransfer.effectAllowed = 'move';
        }}
        onClick={() => { if (!isEditing) { onSelectSession(s.id); closeNarrow(); } }}
        className={`group relative flex items-center ${
          indented ? 'pl-6 pr-2' : 'px-2.5'
        } py-1.5 rounded-lg cursor-pointer transition ${
          isActive
            ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
            : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--text-primary)]'
        }`}
      >
        {isEditing ? (
          <div className="flex-1 flex items-center gap-1 min-w-0" onClick={(e) => e.stopPropagation()}>
            <input
              autoFocus
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && !e.nativeEvent.isComposing) commitEdit(s.id);
                if (e.key === 'Escape') setEditingId(null);
              }}
              className="w-full bg-[var(--bg-main)] border border-[var(--border-strong)] rounded px-1.5 py-0.5 text-xs focus:outline-none"
            />
            <button type="button" onClick={() => commitEdit(s.id)} className="p-0.5 text-emerald-500">
              <Check className="w-3.5 h-3.5" />
            </button>
            <button type="button" onClick={() => setEditingId(null)} className="p-0.5 text-[var(--text-muted)]">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        ) : (
          <>
            <span className="flex-1 text-[13px] truncate pr-1">
              {s.is_archived ? '📦 ' : ''}
              {s.title}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                const rect = (e.currentTarget as HTMLElement).getBoundingClientRect();
                setMenuFlipUp(rect.bottom > window.innerHeight - 240);
                setMenuSessionId(isMenuOpen ? null : s.id);
              }}
              className={`p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] transition ${
                isMenuOpen ? 'opacity-100' : 'opacity-0 group-hover:opacity-100'
              }`}
              title="更多操作"
            >
              <MoreHorizontal className="w-3.5 h-3.5" />
            </button>

            {isMenuOpen && (
              <div
                ref={menuRef}
                onClick={(e) => e.stopPropagation()}
                className={`absolute right-2 ${
                  menuFlipUp ? 'bottom-full mb-1' : 'top-full mt-1'
                } w-44 rounded-xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl py-1 z-40 text-xs`}
              >
                <button
                  type="button"
                  onClick={() => {
                    setMenuSessionId(null);
                    onTogglePin(s);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface)] text-left"
                >
                  <Pin className="w-3.5 h-3.5" />
                  {s.is_pinned ? '取消置顶' : '置顶'}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMenuSessionId(null);
                    setEditingId(s.id);
                    setEditTitle(s.title);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface)] text-left"
                >
                  <Pencil className="w-3.5 h-3.5" />
                  重命名
                </button>

                {s.project_id && (
                  <button
                    type="button"
                    onClick={() => {
                      setMenuSessionId(null);
                      onMoveSessionToProject(s.id, null);
                    }}
                    className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface)] text-left"
                  >
                    <FolderOutput className="w-3.5 h-3.5" />
                    移出项目
                  </button>
                )}

                {projects.length > 0 && (
                  <div className="px-3 py-1.5 border-y border-[var(--border-subtle)] my-1 space-y-0.5">
                    <div className="flex items-center gap-1.5 text-[10px] text-[var(--text-muted)]">
                      <FolderInput className="w-3 h-3" />
                      移入项目
                    </div>
                    {projects.map((proj) => (
                      <button
                        key={proj.id}
                        type="button"
                        onClick={() => {
                          setMenuSessionId(null);
                          onMoveSessionToProject(s.id, proj.id);
                        }}
                        className={`w-full text-left px-2 py-1 rounded hover:bg-[var(--bg-surface)] truncate ${
                          s.project_id === proj.id ? 'font-semibold text-sky-500' : ''
                        }`}
                      >
                        {proj.name}
                      </button>
                    ))}
                  </div>
                )}

                <a
                  href={`/api/sessions/${s.id}/export?format=markdown`}
                  download
                  onClick={() => setMenuSessionId(null)}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface)] text-left"
                >
                  <Download className="w-3.5 h-3.5" />
                  导出 Markdown
                </a>
                <button
                  type="button"
                  onClick={() => {
                    setMenuSessionId(null);
                    onToggleArchive(s);
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-[var(--bg-surface)] text-left"
                >
                  <Archive className="w-3.5 h-3.5" />
                  {s.is_archived ? '取消归档' : '归档'}
                </button>
                <div className="my-1 border-t border-[var(--border-subtle)]" />
                <button
                  type="button"
                  onClick={() => {
                    setMenuSessionId(null);
                    if (window.confirm(`确认永久删除对话「${s.title}」？此操作不可撤销。`)) {
                      onDeleteSession(s.id);
                    }
                  }}
                  className="w-full flex items-center gap-2 px-3 py-1.5 hover:bg-rose-500/10 text-rose-500 text-left"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  删除
                </button>
              </div>
            )}
          </>
        )}
      </div>
    );
  };

  useEffect(() => {
    const narrow = window.matchMedia('(max-width: 760px)');
    const collapse = () => { if (narrow.matches) setSidebarOpen(false); };
    collapse();
    narrow.addEventListener('change', collapse);
    return () => narrow.removeEventListener('change', collapse);
  }, [setSidebarOpen]);

  const closeNarrow = () => {
    if (window.matchMedia('(max-width: 760px)').matches) setSidebarOpen(false);
  };
  useEffect(() => {
    if (activeModal) closeNarrow();
  }, [activeModal]);
  if (!sidebarOpen) return null;

  return (
    <>
    <button className="sidebar-backdrop" aria-label="关闭导航" onClick={() => setSidebarOpen(false)} />
    <aside className="app-sidebar w-[228px] shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] flex flex-col h-full select-none text-[12.5px]">
      {/* Top Product Mode Switcher: Codex ⇄ ChatGPT */}
      <div className="h-10 px-2.5 flex items-center justify-between relative" ref={modeRef}>
        <button
          type="button"
          onClick={() => setModeMenuOpen((v) => !v)}
          className="inline-flex items-center gap-1 px-1.5 py-1 rounded-lg hover:bg-[var(--bg-surface)] text-[14px] font-semibold tracking-tight transition"
          title="切换模式"
        >
          <span>{productMode === 'codex' ? 'Codex' : 'ChatGPT'}</span>
          <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)]" />
        </button>

        {modeMenuOpen && (
          <div className="absolute left-2.5 top-full mt-1 w-52 rounded-xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1 z-40 text-xs">
            <button
              type="button"
              onClick={() => {
                setProductMode('codex');
                setModeMenuOpen(false);
              }}
              className={`w-full text-left px-2.5 py-2 rounded-lg transition ${
                productMode === 'codex' ? 'bg-[var(--bg-surface)] font-medium' : 'hover:bg-[var(--bg-surface)]/60'
              }`}
            >
              <div className="font-semibold">Codex</div>
              <div className="text-[10.5px] text-[var(--text-muted)]">编写、调试和审查代码</div>
            </button>
            <button
              type="button"
              onClick={() => {
                setProductMode('chatgpt');
                setModeMenuOpen(false);
              }}
              className={`w-full text-left px-2.5 py-2 rounded-lg transition ${
                productMode === 'chatgpt' ? 'bg-[var(--bg-surface)] font-medium' : 'hover:bg-[var(--bg-surface)]/60'
              }`}
            >
              <div className="font-semibold">ChatGPT</div>
              <div className="text-[10.5px] text-[var(--text-muted)]">创作、学习和探索</div>
            </button>
          </div>
        )}

        <div className="flex items-center gap-0.5">
          <button
            type="button"
            onClick={() => setActiveModal('command')}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
            title="搜索对话 (Ctrl+K)"
          >
            <Search className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
            title="收起侧边栏"
          >
            <PanelLeftClose className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Primary Nav aligned to ChatGPT.exe 26.1215 */}
      <div className="px-2 pb-1.5 space-y-0.5 text-[12.5px]">
        <button
          type="button"
          onClick={() => { onCreateSession(null); closeNarrow(); }}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] transition"
        >
          <SquarePen className="w-4 h-4 text-[var(--text-secondary)]" />
          <span>新对话</span><kbd className="ml-auto text-[10px] text-[var(--text-muted)]">Ctrl ⇧ O</kbd>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('plugins')}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
        >
          <Plug className="w-4 h-4" />
          <span>插件</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveModal('automations')}
          className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
        >
          <Clock className="w-4 h-4" />
          <span>自动化</span>
        </button>

        <div className="relative" ref={moreRef}>
          <button
            type="button"
            onClick={() => setMoreMenuOpen((v) => !v)}
            className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg transition ${
              libraryViewOpen
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
          >
            <MoreHorizontal className="w-4 h-4" />
            <span>更多</span>
          </button>

          {moreMenuOpen && (
            <div className="absolute left-0 top-full mt-1 w-48 rounded-xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1 z-40 text-xs space-y-0.5">
              {onOpenLibrary && (
                <button
                  type="button"
                  onClick={() => {
                    setMoreMenuOpen(false);
                    closeNarrow();
                    onOpenLibrary();
                  }}
                  className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-left"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>资料库</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setActiveModal('presets');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-left"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>GPTs</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setActiveModal('command');
                }}
                className="w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-left"
              >
                <Search className="w-3.5 h-3.5" />
                <span>搜索对话</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setMoreMenuOpen(false);
                  setActivityFilter((v) => !v);
                }}
                className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-left"
              >
                <span className="flex items-center gap-2.5">
                  <Activity className="w-3.5 h-3.5" />
                  <span>最近活动</span>
                </span>
                {activityFilter && <Check className="w-3 h-3 text-sky-500" />}
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Scrollable Pinned + Projects Tree + Recents */}
      <div className="flex-1 overflow-y-auto px-2.5 py-1 space-y-4">
        {pinnedSessions.length > 0 && (
          <div className="space-y-0.5">
            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">置顶</div>
            {pinnedSessions.map((s) => renderSessionRow(s))}
          </div>
        )}

        {/* Projects Tree with Drag & Drop + Project ... Menu */}
        <div className="space-y-1">
          <div className="flex items-center justify-between px-2.5 py-1">
            <span className="text-[11px] font-medium text-[var(--text-muted)]">项目</span>
            <button
              type="button"
              onClick={() => { closeNarrow(); onQuickCreateProject(); }}
              className="p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              title="新建项目"
            >
              <Plus className="w-3.5 h-3.5" />
            </button>
          </div>

          {projects.length === 0 ? (
            <button
              type="button"
              onClick={() => { closeNarrow(); onQuickCreateProject(); }}
              className="w-full flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
            >
              <FolderPlus className="w-3.5 h-3.5" />
              <span>添加项目</span>
            </button>
          ) : (
            projects.map((p) => {
              const isCollapsed = Boolean(collapsedProjects[p.id]);
              const childChats = projectSessionMap[p.id] || [];
              const isSelected = activeProjectViewId === p.id;
              const isDragOver = dragOverProjId === p.id;
              const pColorCls = FOLDER_COLOR_CLS[p.color || 'default'] || FOLDER_COLOR_CLS.default;

              return (
                <div key={p.id} className="space-y-0.5">
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOverProjId(p.id);
                    }}
                    onDragLeave={() => setDragOverProjId((prev) => (prev === p.id ? null : prev))}
                    onDrop={async (e) => {
                      e.preventDefault();
                      setDragOverProjId(null);
                      const sid = e.dataTransfer.getData('text/plain');
                      if (sid) await onMoveSessionToProject(sid, p.id);
                    }}
                    className={`group relative flex items-center gap-1 px-2 py-1.5 rounded-lg cursor-pointer transition ${
                      isDragOver
                        ? 'ring-2 ring-sky-500 bg-sky-500/10'
                        : isSelected
                          ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                          : 'text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/70'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setCollapsedProjects((prev) => ({ ...prev, [p.id]: !prev[p.id] }));
                      }}
                      className="p-0.5 text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      {isCollapsed ? <ChevronRight className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                    </button>
                    <div
                      onClick={() => { onOpenProjectView(p.id); closeNarrow(); }}
                      className="flex-1 flex items-center gap-1.5 min-w-0"
                    >
                      <Folder className={`w-3.5 h-3.5 shrink-0 ${pColorCls}`} />
                      <span className="text-[13px] truncate">{p.name}</span>
                    </div>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setProjMenuId((prev) => (prev === p.id ? null : p.id));
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="项目操作"
                    >
                      <MoreHorizontal className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onCreateSession(p.id);
                        closeNarrow();
                      }}
                      className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      title="在此项目新建对话"
                    >
                      <Plus className="w-3.5 h-3.5" />
                    </button>

                    {projMenuId === p.id && (
                      <div
                        ref={projMenuRef}
                        onClick={(e) => e.stopPropagation()}
                        className="absolute right-2 top-full mt-1 w-44 rounded-xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1.5 z-40 text-xs space-y-1"
                      >
                        <button
                          type="button"
                          onClick={() => {
                            setProjMenuId(null);
                            handleRenameProject(p);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-[var(--bg-surface)] text-left"
                        >
                          <Pencil className="w-3 h-3" />
                          重命名项目
                        </button>
                        <div className="flex items-center gap-1.5 px-2 py-1">
                          {FOLDER_COLORS.map((c) => (
                            <button
                              key={c}
                              type="button"
                              onClick={async () => {
                                await api.updateProject(p.id, { color: c });
                                await refreshProjects();
                              }}
                              className={`w-3.5 h-3.5 rounded-full bg-current ${FOLDER_COLOR_CLS[c]} ${
                                (p.color || 'default') === c ? 'ring-2 ring-offset-1 ring-[var(--text-primary)]' : 'opacity-65'
                              }`}
                              title={c}
                            />
                          ))}
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setProjMenuId(null);
                            handleDeleteProject(p);
                          }}
                          className="w-full flex items-center gap-2 px-2 py-1 rounded-lg hover:bg-rose-500/10 text-rose-500 text-left"
                        >
                          <Trash2 className="w-3 h-3" />
                          移除项目
                        </button>
                      </div>
                    )}
                  </div>

                  {!isCollapsed && childChats.length > 0 && (
                    <div className="space-y-0.5">{childChats.map((s) => renderSessionRow(s, true))}</div>
                  )}
                </div>
              );
            })
          )}
        </div>

        {/* Date-Grouped Recents */}
        {groupedRecents.length === 0 ? (
          <div className="space-y-0.5">
            <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">最近</div>
            <div className="px-2.5 py-2 text-xs text-[var(--text-muted)]">暂无记录</div>
          </div>
        ) : (
          groupedRecents.map((group) => (
            <div key={group.label} className="space-y-0.5">
              <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                {group.label}
              </div>
              {group.items.map((s) => renderSessionRow(s))}
            </div>
          ))
        )}
      </div>

      {/* Slim Footer */}
      <div className="px-2.5 py-2 border-t border-[var(--border-subtle)]">
        <button
          type="button"
          onClick={() => setActiveModal('settings')}
          className="w-full flex items-center justify-between px-2 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] transition"
        >
          <div className="flex items-center gap-2 min-w-0">
            <span className="w-5 h-5 rounded-full bg-[var(--text-primary)] text-[var(--bg-main)] text-[10px] font-bold flex items-center justify-center shrink-0">
              L
            </span>
            <span className="text-xs text-[var(--text-secondary)] truncate">
              设置 · {enabledProviderCount} 个模型提供商
            </span>
          </div>
          <Settings className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
        </button>

        {showArchived && (
          <button
            type="button"
            onClick={() => setShowArchived(false)}
            className="w-full mt-1 text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)] py-0.5"
          >
            退出已归档视图
          </button>
        )}
      </div>
    </aside>
    </>
  );
};
