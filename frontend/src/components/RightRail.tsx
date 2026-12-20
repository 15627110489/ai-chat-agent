import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  FileCode2,
  FolderOpen,
  GitBranch,
  Globe,
  Maximize2,
  Minimize2,
  PanelRightClose,
  Plus,
  RefreshCw,
  Search,
  Terminal,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type {
  CanvasArtifact,
  CitationSource,
  FileTreeNode,
  Message,
  ProjectGitSummary,
} from '../types';
import { BrowserPanel } from './BrowserPanel';
import { CanvasPanel } from './CanvasPanel';
import { extractChatOutputs, type SummaryOutputItem } from './ChatSummaryCard';
import { SourcesDrawer } from './SourcesDrawer';
import { TerminalDrawer } from './TerminalDrawer';

interface RightRailProps {
  messages: Message[];
  projectId: string | null;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
  onOpenAllSources: (sources: CitationSource[]) => void;
  onAskAI?: (instruction: string, code: string, language: string) => void;
  onAskAboutPage?: (payload: {
    url: string;
    title: string;
    comment: string;
    excerpt?: string;
  }) => void;
}

function flattenFiles(nodes: FileTreeNode[]): FileTreeNode[] {
  const out: FileTreeNode[] = [];
  for (const n of nodes) {
    if (n.type === 'file') out.push(n);
    if (n.children) out.push(...flattenFiles(n.children));
  }
  return out;
}

export const RightRail: React.FC<RightRailProps> = ({
  messages,
  projectId,
  onOpenCanvas,
  onAskAI,
  onAskAboutPage,
}) => {
  const {
    rightRailOpen,
    rightTabs,
    activeRightTabId,
    setRightRailOpen,
    openBrowserTab,
    openNewTab,
    openOutputTab,
    setActiveRightTab,
    updateRightTab,
    closeRightTab,
  } = useAppStore();

  const [expanded, setExpanded] = useState(false);
  const [launcherQuery, setLauncherQuery] = useState('');
  const [gitInfo, setGitInfo] = useState<ProjectGitSummary | null>(null);
  const [gitLoading, setGitLoading] = useState(false);
  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);

  const outputs = useMemo(() => extractChatOutputs(messages), [messages]);
  const activeTab = rightTabs.find((t) => t.id === activeRightTabId) || rightTabs[0] || null;

  const refreshGit = async () => {
    if (!projectId) return;
    setGitLoading(true);
    try {
      setGitInfo(await api.getProjectGit(projectId));
    } catch {
      setGitInfo(null);
    } finally {
      setGitLoading(false);
    }
  };

  const refreshFiles = async () => {
    if (!projectId) return;
    setFilesLoading(true);
    try {
      const res = await api.getProjectTree(projectId);
      setFileTree(res.tree || []);
    } catch {
      setFileTree([]);
    } finally {
      setFilesLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab?.kind === 'changes' && projectId) refreshGit();
    if ((activeTab?.kind === 'files' || activeTab?.kind === 'new_tab') && projectId) refreshFiles();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [activeTab?.kind, projectId]);

  const flatFiles = useMemo(() => flattenFiles(fileTree), [fileTree]);
  const matchingFiles = useMemo(() => {
    const q = launcherQuery.trim().toLowerCase();
    if (!q || /^https?:\/\//i.test(q)) return [];
    return flatFiles
      .filter((f) => f.name.toLowerCase().includes(q) || f.path.toLowerCase().includes(q))
      .slice(0, 6);
  }, [flatFiles, launcherQuery]);

  if (!rightRailOpen || rightTabs.length === 0) return null;

  const handleOpenFileNode = async (node: FileTreeNode) => {
    if (!projectId || node.type === 'dir') return;
    try {
      const f = await api.readProjectFile(projectId, node.path);
      openOutputTab({
        title: f.name,
        language: f.language,
        code: f.content,
        filePath: f.path,
        projectId,
      });
    } catch {
      // ignore
    }
  };

  const handleOpenOutput = async (o: SummaryOutputItem) => {
    if (o.kind === 'file' && o.filePath && projectId) {
      try {
        const f = await api.readProjectFile(projectId, o.filePath);
        onOpenCanvas({
          title: f.name,
          language: f.language,
          code: f.content,
          filePath: f.path,
          projectId,
        });
        return;
      } catch {
        // fallback
      }
    }
    onOpenCanvas({
      title: o.title,
      language: o.language,
      code: o.code,
      filePath: o.filePath,
      projectId: projectId || undefined,
    });
  };

  const handleLauncherSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeTab) return;
    const raw = launcherQuery.trim();
    if (!raw) return;
    let url = '';
    if (/^https?:\/\//i.test(raw)) url = raw;
    else if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(raw)) url = `http://${raw}`;
    else if (/^[^\s]+\.[^\s]+/.test(raw) && !raw.includes(' ')) url = `https://${raw}`;
    else url = `https://duckduckgo.com/?q=${encodeURIComponent(raw)}`;

    let label = url;
    try {
      label = new URL(url).hostname.replace(/^www\./, '') || url;
    } catch {
      // keep raw
    }
    updateRightTab(activeTab.id, { kind: 'browser', title: label, url } as never);
    setLauncherQuery('');
  };

  const convertActiveTab = (kind: 'browser' | 'changes' | 'terminal' | 'files') => {
    if (!activeTab) return;
    const title =
      kind === 'browser'
        ? '浏览器'
        : kind === 'changes'
          ? '变更'
          : kind === 'terminal'
            ? '终端'
            : '文件';
    if (kind === 'browser') {
      updateRightTab(activeTab.id, { kind: 'browser', title, url: '' } as never);
    } else {
      updateRightTab(activeTab.id, { kind, title } as never);
    }
  };

  const renderFileTree = (nodes: FileTreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => (
      <div key={node.path}>
        <button
          type="button"
          onClick={() => handleOpenFileNode(node)}
          style={{ paddingLeft: `${12 + depth * 14}px` }}
          className="w-full text-left py-1.5 pr-3 flex items-center gap-2 text-xs hover:bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] truncate"
        >
          {node.type === 'dir' ? (
            <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
          ) : (
            <FileCode2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          )}
          <span className="truncate">{node.name}</span>
        </button>
        {node.children && node.children.length > 0 && renderFileTree(node.children, depth + 1)}
      </div>
    ));

  return (
    <aside
      className={`${
        expanded ? 'w-[58%] max-w-[920px]' : 'w-[44%] max-w-[680px]'
      } min-w-[380px] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-main)] flex flex-col h-full transition-all`}
    >
      {/* Tab Bar matching ChatGPT.exe 26.1215 screenshot */}
      <div className="h-12 px-2.5 border-b border-[var(--border-subtle)] flex items-center gap-1 shrink-0">
        <div className="flex-1 flex items-center gap-1 overflow-x-auto no-scrollbar min-w-0">
          {rightTabs.map((tab) => {
            const isActive = tab.id === activeTab?.id;
            const Icon =
              tab.kind === 'new_tab'
                ? Plus
                : tab.kind === 'browser'
                  ? Globe
                  : tab.kind === 'terminal'
                    ? Terminal
                    : tab.kind === 'output'
                      ? FileCode2
                      : tab.kind === 'sources'
                        ? BookOpen
                        : tab.kind === 'changes'
                          ? GitBranch
                          : FolderOpen;
            return (
              <div
                key={tab.id}
                onClick={() => setActiveRightTab(tab.id)}
                className={`group flex items-center gap-1.5 px-3 py-1.5 rounded-full text-xs cursor-pointer max-w-[180px] shrink-0 transition ${
                  isActive
                    ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/60'
                }`}
              >
                <Icon className="w-3.5 h-3.5 shrink-0 opacity-80" />
                <span className="truncate">{tab.title}</span>
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    closeRightTab(tab.id);
                  }}
                  className="p-0.5 rounded-full hover:bg-[var(--bg-surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  title="关闭标签页"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            onClick={openNewTab}
            className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition shrink-0"
            title="新建标签页"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition shrink-0"
          title={expanded ? '还原宽度' : '加宽右侧栏'}
        >
          {expanded ? <Minimize2 className="w-3.5 h-3.5" /> : <Maximize2 className="w-3.5 h-3.5" />}
        </button>
        <button
          type="button"
          onClick={() => setRightRailOpen(false)}
          className="p-1.5 rounded-full text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition shrink-0"
          title="关闭右侧栏"
        >
          <PanelRightClose className="w-4 h-4" />
        </button>
      </div>

      {/* Active Tab Content */}
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        {activeTab?.kind === 'new_tab' && (
          <div className="flex-1 overflow-y-auto px-6 py-10 flex flex-col items-center">
            <div className="w-full max-w-[380px] space-y-6 my-auto">
              {/* Pill Search / URL Input */}
              <form onSubmit={handleLauncherSubmit} className="relative">
                <Search className="w-4 h-4 text-[var(--text-muted)] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  autoFocus
                  value={launcherQuery}
                  onChange={(e) => setLauncherQuery(e.target.value)}
                  placeholder="搜索文件或输入 URL"
                  className="w-full pl-10 pr-4 py-2.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-subtle)] shadow-[0_2px_10px_rgba(0,0,0,0.04)] text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--border-strong)]"
                />
              </form>

              {matchingFiles.length > 0 && (
                <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] p-1 space-y-0.5">
                  {matchingFiles.map((f) => (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() => handleOpenFileNode(f)}
                      className="w-full text-left px-3 py-1.5 rounded-lg hover:bg-[var(--bg-surface)] flex items-center gap-2 text-xs"
                    >
                      <FileCode2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate">{f.path}</span>
                    </button>
                  ))}
                </div>
              )}

              {/* 打开 (2x2 Grid matching screenshot) */}
              <div className="space-y-2.5">
                <div className="text-[11.5px] font-medium text-[var(--text-muted)] px-1">打开</div>
                <div className="grid grid-cols-2 gap-2.5">
                  <button
                    type="button"
                    onClick={() => convertActiveTab('browser')}
                    className="p-3.5 rounded-2xl bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface)] text-left flex flex-col gap-2 transition"
                  >
                    <Globe className="w-4 h-4 text-[var(--text-primary)]" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">浏览器</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => convertActiveTab('changes')}
                    className="p-3.5 rounded-2xl bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface)] text-left flex flex-col gap-2 transition"
                  >
                    <GitBranch className="w-4 h-4 text-[var(--text-primary)]" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">变更</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => convertActiveTab('terminal')}
                    className="p-3.5 rounded-2xl bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface)] text-left flex flex-col gap-2 transition"
                  >
                    <Terminal className="w-4 h-4 text-[var(--text-primary)]" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">终端</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => convertActiveTab('files')}
                    className="p-3.5 rounded-2xl bg-[var(--bg-surface)]/70 hover:bg-[var(--bg-surface)] text-left flex flex-col gap-2 transition"
                  >
                    <FolderOpen className="w-4 h-4 text-[var(--text-primary)]" />
                    <span className="text-xs font-medium text-[var(--text-primary)]">文件</span>
                  </button>
                </div>
              </div>

              {/* 推荐 (Outputs / Images / Files from current chat) */}
              {outputs.length > 0 && (
                <div className="space-y-2">
                  <div className="text-[11.5px] font-medium text-[var(--text-muted)] px-1">推荐</div>
                  <div className="space-y-1">
                    {outputs.slice(0, 5).map((o) => (
                      <button
                        key={o.id}
                        type="button"
                        onClick={() => handleOpenOutput(o)}
                        className="w-full text-left px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] flex items-center gap-3 transition"
                      >
                        {o.imageUrl ? (
                          <img
                            src={o.imageUrl}
                            alt={o.title}
                            className="w-8 h-8 rounded-lg object-cover border border-[var(--border-subtle)] shrink-0"
                          />
                        ) : (
                          <div className="w-8 h-8 rounded-lg bg-[var(--bg-surface)] flex items-center justify-center shrink-0">
                            <FileCode2 className="w-4 h-4 text-[var(--text-muted)]" />
                          </div>
                        )}
                        <div className="min-w-0">
                          <div className="text-xs font-medium text-[var(--text-primary)] truncate">
                            {o.title}
                          </div>
                          <div className="text-[11px] text-[var(--text-muted)]">{o.subtitle}</div>
                        </div>
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {activeTab?.kind === 'browser' && (
          <BrowserPanel
            url={activeTab.url}
            onNavigate={(nextUrl, nextTitle) => {
              let label = nextTitle || activeTab.title;
              if (!nextTitle && nextUrl) {
                try {
                  label = new URL(nextUrl).hostname.replace(/^www\./, '') || nextUrl;
                } catch {
                  label = nextUrl;
                }
              }
              updateRightTab(activeTab.id, { url: nextUrl, title: label });
            }}
            onAskAboutPage={onAskAboutPage}
          />
        )}

        {activeTab?.kind === 'terminal' && (
          <TerminalDrawer
            embedded
            isOpen
            projectId={projectId}
            onClose={() => closeRightTab(activeTab.id)}
          />
        )}

        {activeTab?.kind === 'output' &&
          (activeTab.artifact.language === 'image' ? (
            <div className="flex-1 overflow-auto p-6 flex flex-col items-center justify-center gap-4 bg-[var(--bg-sidebar)]/30">
              <img
                src={activeTab.artifact.code}
                alt={activeTab.artifact.title}
                className="max-w-full max-h-[75vh] rounded-xl border border-[var(--border-subtle)] shadow-sm object-contain bg-white"
              />
              <a
                href={activeTab.artifact.code}
                download={activeTab.artifact.title}
                className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-strong)] text-xs font-medium hover:bg-[var(--bg-surface)] transition"
              >
                <Download className="w-3.5 h-3.5" />
                <span>下载图像</span>
              </a>
            </div>
          ) : (
            <CanvasPanel
              embedded
              artifact={activeTab.artifact}
              onClose={() => closeRightTab(activeTab.id)}
              onChangeCode={(nextCode) =>
                updateRightTab(activeTab.id, {
                  artifact: { ...activeTab.artifact, code: nextCode },
                })
              }
              onAskAI={onAskAI}
            />
          ))}

        {activeTab?.kind === 'sources' && (
          <SourcesDrawer
            embedded
            sources={activeTab.sources}
            onClose={() => closeRightTab(activeTab.id)}
            onOpenUrl={(url, title) => openBrowserTab(url, title)}
          />
        )}

        {activeTab?.kind === 'changes' && (
          <div className="flex-1 overflow-y-auto p-4 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-[13px]">变更</span>
              {projectId && (
                <button
                  type="button"
                  onClick={refreshGit}
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)]"
                  title="刷新"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${gitLoading ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
            {!projectId ? (
              <p className="text-[var(--text-muted)]">
                当前对话未绑定工程项目。在左侧打开或新建一个绑定本地目录的项目后，可在此查看 Git 变更与 Diff。
              </p>
            ) : !gitInfo?.is_git_repo ? (
              <p className="text-[var(--text-muted)]">当前项目目录不是 Git 仓库。</p>
            ) : (
              <>
                <div className="text-[11px] text-[var(--text-muted)] font-mono">
                  Branch: {gitInfo.branch || 'HEAD'} · {gitInfo.total_changes || 0} changes
                </div>
                {(gitInfo.files || []).length > 0 && (
                  <div className="space-y-1">
                    {gitInfo.files!.map((f) => (
                      <div
                        key={f.path}
                        className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] flex items-center justify-between gap-2 font-mono text-[11px]"
                      >
                        <span className="truncate">{f.path}</span>
                        <span className="text-amber-500 shrink-0">{f.status}</span>
                      </div>
                    ))}
                  </div>
                )}
                {gitInfo.diff && (
                  <pre className="p-3 rounded-xl bg-[var(--bg-sidebar)] border border-[var(--border-subtle)] text-[11px] font-mono overflow-x-auto whitespace-pre-wrap">
                    {gitInfo.diff}
                  </pre>
                )}
              </>
            )}
          </div>
        )}

        {activeTab?.kind === 'files' && (
          <div className="flex-1 overflow-y-auto py-2">
            <div className="px-3 pb-2 flex items-center justify-between">
              <span className="font-semibold text-[13px]">文件</span>
              {projectId && (
                <button
                  type="button"
                  onClick={refreshFiles}
                  className="p-1 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)]"
                  title="刷新"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${filesLoading ? 'animate-spin' : ''}`} />
                </button>
              )}
            </div>
            {!projectId ? (
              <p className="px-3 text-xs text-[var(--text-muted)]">
                当前对话未绑定工程项目。绑定本地目录后，可在此浏览并打开文件。
              </p>
            ) : fileTree.length === 0 ? (
              <p className="px-3 text-xs text-[var(--text-muted)]">暂无文件或正在加载...</p>
            ) : (
              renderFileTree(fileTree)
            )}
          </div>
        )}
      </div>
    </aside>
  );
};
