import React, { useEffect, useMemo, useState } from 'react';
import {
  FileCode2,
  FolderOpen,
  GitBranch,
  Globe,
  Search,
  Terminal,
  ArrowUpRight,
} from 'lucide-react';
import type { useProjectGit } from '../store/useProjectGit';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type {
  CanvasArtifact,
  CitationSource,
  FileTreeNode,
  Message,
} from '../types';
import { RailFrame } from './RailFrame';
import { BrowserPanel } from './BrowserPanel';
import { CanvasPanel } from './CanvasPanel';
import { extractChatOutputs, type SummaryOutputItem } from './ChatSummaryCard';
import { MediaFileViewer } from './MediaFileViewer';
import { SourcesDrawer } from './SourcesDrawer';
import { SplitDiffView } from './SplitDiffView';
import { TerminalDrawer } from './TerminalDrawer';
import { WorkspaceFileSidebar } from './WorkspaceFileSidebar';

function detectMediaType(name: string): 'image' | 'video' | 'audio' | 'pdf' | null {
  const lower = name.toLowerCase();
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lower)) return 'image';
  if (/\.(mp4|webm|mov|mkv)$/i.test(lower)) return 'video';
  if (/\.(mp3|wav|ogg|m4a|flac)$/i.test(lower)) return 'audio';
  if (/\.pdf$/i.test(lower)) return 'pdf';
  return null;
}

interface RightRailProps {
  onComment: (text: string) => void;
  git: ReturnType<typeof useProjectGit>;
  messages: Message[];
  projectId: string | null;
  projectName?: string | null;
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
  messages, onComment,
  git: { gitInfo, gitLoading, refreshGit, fileRevision },
  projectId,
  projectName,
  onOpenCanvas,
  onAskAI,
  onAskAboutPage,
}) => {
  const {
    rightRailOpen,
    rightTabs,
    activeRightTabId,
    openSpecialTab,
    openBrowserTab,
    openOutputTab,
    updateRightTab,
    closeRightTab,
  } = useAppStore();

  const [fileError, setFileError] = useState('');
  const project = useAppStore(s => s.projects.find(p => p.id === projectId));
  const [fileSidebarOpen, setFileSidebarOpen] = useState(false);
  const [launcherQuery, setLauncherQuery] = useState('');
  const [fileTree, setFileTree] = useState<FileTreeNode[]>([]);
  const [filesLoading, setFilesLoading] = useState(false);

  const outputs = useMemo(() => extractChatOutputs(messages), [messages]);
  const activeTab = rightTabs.find((t) => t.id === activeRightTabId) || rightTabs[0] || null;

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
    if (projectId && ['changes', 'files', 'output', 'new_tab'].includes(activeTab?.kind ?? '')) {
      void refreshFiles();
    }
  }, [activeTab?.kind, projectId, fileRevision]);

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
    setFileError('');
    const mediaType = detectMediaType(node.name);
    if (mediaType) {
      openOutputTab({
        title: node.name,
        language: mediaType,
        code: `/api/projects/${projectId}/raw?path=${encodeURIComponent(node.path)}`,
        filePath: node.path,
        projectId,
      });
      return;
    }
    try {
      const f = await api.readProjectFile(projectId, node.path);
      openOutputTab({
        title: f.name,
        language: f.language,
        code: f.content,
        filePath: f.path,
        projectId,
      });
    } catch (error) {
      setFileError(error instanceof Error ? error.message : '打开文件失败');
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
    if (matchingFiles.length && !raw.includes('://')) {
      void handleOpenFileNode(matchingFiles[0]);
      return;
    }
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

  const showTool = (kind: 'browser' | 'changes' | 'terminal' | 'files') => {
    if (activeTab?.kind === 'new_tab') closeRightTab(activeTab.id);
    if (kind === 'browser') openBrowserTab('', '浏览器');
    else openSpecialTab(kind);
    setLauncherQuery('');
  };

  return (
    <RailFrame>
      {fileError && <button className="rail-alert" onClick={() => setFileError('')}>{fileError} ×</button>}
      {activeTab?.kind === 'new_tab' && (
        <div className="rail-launch">
          <form onSubmit={handleLauncherSubmit}>
            <Search size={16}/>
            <input autoFocus value={launcherQuery} onChange={e => setLauncherQuery(e.target.value)}
              placeholder="搜索文件或输入网址" aria-label="搜索文件或输入网址"/>
            <kbd>↵</kbd>
          </form>
          {matchingFiles.map(file => (
            <button key={file.path} onClick={() => handleOpenFileNode(file)}>
              <FileCode2 size={15} /><span>{file.path}</span>
            </button>
          ))}
          <h3>打开</h3>
          {project?.workspace_path && <>
            <button onClick={() => showTool('changes')}><GitBranch size={16}/>变更
              <small>{gitInfo?.total_changes ?? ''}</small></button>
            <button onClick={() => showTool('files')}><FolderOpen size={16}/>项目文件
              <small>{project.name}</small></button>
          </>}
          <button onClick={() => showTool('browser')}><Globe size={16}/>浏览器<ArrowUpRight size={14}/></button>
          {project?.workspace_path && <button onClick={() => showTool('terminal')}><Terminal size={16}/>终端</button>}
          {!!outputs.length && <h3>对话输出</h3>}
          {outputs.slice(0, 6).map((item, i) => (
            <button key={i} onClick={() => handleOpenOutput(item)}>
              <FileCode2 size={15}/><span>{item.title}</span><small>{item.subtitle}</small>
            </button>
          ))}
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
          (['image', 'video', 'audio', 'pdf'].includes(activeTab.artifact.language) ? (
            <div className="flex-1 min-h-0 flex overflow-hidden">
              <MediaFileViewer
                title={activeTab.artifact.title}
                mediaType={activeTab.artifact.language as 'image' | 'video' | 'audio' | 'pdf'}
                src={activeTab.artifact.code}
                filePath={activeTab.artifact.filePath}
                projectName={projectName}
                fileSidebarOpen={fileSidebarOpen && Boolean(projectId)}
                onToggleFileSidebar={projectId ? () => setFileSidebarOpen((v) => !v) : undefined}
              />
              {projectId && fileSidebarOpen && (
                <WorkspaceFileSidebar
                  tree={fileTree}
                  gitInfo={gitInfo}
                  loading={filesLoading}
                  onRefresh={() => {
                    refreshFiles();
                    refreshGit();
                  }}
                  onSelectFile={handleOpenFileNode}
                  activePath={activeTab.artifact.filePath || null}
                />
              )}
            </div>
          ) : (
            <div className="flex-1 min-h-0 flex overflow-hidden">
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
              {projectId && fileSidebarOpen && (
                <WorkspaceFileSidebar
                  tree={fileTree}
                  gitInfo={gitInfo}
                  loading={filesLoading}
                  onRefresh={() => {
                    refreshFiles();
                    refreshGit();
                  }}
                  onSelectFile={handleOpenFileNode}
                  activePath={activeTab.artifact.filePath || null}
                />
              )}
            </div>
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
          <SplitDiffView
            projectId={projectId}
            gitInfo={gitInfo}
            loading={gitLoading}
            fileRevision={fileRevision}
            onRefresh={refreshGit}
            onComment={onComment}
            onOpenFile={path => handleOpenFileNode({ path, type:'file', name: path.split('/').pop() || path })}
            onOpenReview={(markdown, title) =>
              openOutputTab({
                title: title || 'AI Code Review.md',
                language: 'markdown',
                code: markdown,
                projectId: projectId || undefined,
              })
            }
          />
        )}

        {activeTab?.kind === 'files' &&
          (!projectId ? (
            <div className="flex-1 p-5 text-xs text-[var(--text-muted)]">
              当前对话未绑定工程项目。绑定本地目录后，可在此浏览并打开代码、图片、视频等多媒体文件。
            </div>
          ) : (
            <WorkspaceFileSidebar
              embedded
              tree={fileTree}
              gitInfo={gitInfo}
              loading={filesLoading}
              onRefresh={() => {
                refreshFiles();
                refreshGit();
              }}
              onSelectFile={handleOpenFileNode}
            />
          ))}
    </RailFrame>
  );
};
