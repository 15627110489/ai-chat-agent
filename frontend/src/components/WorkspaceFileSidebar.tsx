import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  FileCode2,
  Film,
  Folder,
  FolderOpen,
  Image as ImageIcon,
  Music,
  RefreshCw,
  Search,
} from 'lucide-react';
import type { FileTreeNode, ProjectGitSummary } from '../types';

interface WorkspaceFileSidebarProps {
  tree: FileTreeNode[];
  gitInfo?: ProjectGitSummary | null;
  loading?: boolean;
  onRefresh?: () => void;
  onSelectFile: (node: FileTreeNode) => void;
  onSelectChangedFile?: (path: string) => void;
  activePath?: string | null;
  embedded?: boolean;
}

function fileIcon(name: string) {
  const lower = name.toLowerCase();
  if (/\.(mp4|webm|mov|mkv)$/i.test(lower)) return <Film className="w-3.5 h-3.5 text-purple-500 shrink-0" />;
  if (/\.(png|jpe?g|gif|webp|bmp|svg)$/i.test(lower)) return <ImageIcon className="w-3.5 h-3.5 text-sky-500 shrink-0" />;
  if (/\.(mp3|wav|ogg|m4a|flac)$/i.test(lower)) return <Music className="w-3.5 h-3.5 text-pink-500 shrink-0" />;
  return <FileCode2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />;
}

function filterTree(nodes: FileTreeNode[], query: string): FileTreeNode[] {
  if (!query) return nodes;
  const q = query.toLowerCase();
  const out: FileTreeNode[] = [];
  for (const n of nodes) {
    if (n.type === 'dir') {
      const kids = filterTree(n.children || [], query);
      if (kids.length > 0 || n.name.toLowerCase().includes(q)) {
        out.push({ ...n, children: kids });
      }
    } else if (n.name.toLowerCase().includes(q) || n.path.toLowerCase().includes(q)) {
      out.push(n);
    }
  }
  return out;
}

export const WorkspaceFileSidebar: React.FC<WorkspaceFileSidebarProps> = ({
  tree,
  gitInfo,
  loading,
  onRefresh,
  onSelectFile,
  onSelectChangedFile,
  activePath,
  embedded = false,
}) => {
  const [query, setQuery] = useState('');
  const [expandedDirs, setExpandedDirs] = useState<Record<string, boolean>>({});
  const [changedOpen, setChangedOpen] = useState(true);
  const [allOpen, setAllOpen] = useState(true);

  const filteredTree = useMemo(() => filterTree(tree, query.trim()), [tree, query]);
  const changedFiles = (gitInfo?.files || []).filter(
    (f) => !query.trim() || f.path.toLowerCase().includes(query.trim().toLowerCase())
  );

  const toggleDir = (path: string) => {
    setExpandedDirs((prev) => ({ ...prev, [path]: !(prev[path] ?? false) }));
  };

  const renderNodes = (nodes: FileTreeNode[], depth = 0): React.ReactNode =>
    nodes.map((node) => {
      if (node.type === 'dir') {
        const isOpen = query.trim() ? true : Boolean(expandedDirs[node.path]);
        return (
          <div key={node.path}>
            <button
              type="button"
              onClick={() => toggleDir(node.path)}
              style={{ paddingLeft: `${8 + depth * 12}px` }}
              className="w-full text-left py-1 pr-2 flex items-center gap-1.5 text-[11.5px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)] rounded-md"
            >
              {isOpen ? (
                <ChevronDown className="w-3 h-3 shrink-0 opacity-60" />
              ) : (
                <ChevronRight className="w-3 h-3 shrink-0 opacity-60" />
              )}
              {isOpen ? (
                <FolderOpen className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              ) : (
                <Folder className="w-3.5 h-3.5 text-amber-500 shrink-0" />
              )}
              <span className="truncate">{node.name}</span>
            </button>
            {isOpen && node.children && node.children.length > 0 && renderNodes(node.children, depth + 1)}
          </div>
        );
      }

      const isActive = activePath === node.path;
      return (
        <button
          key={node.path}
          type="button"
          onClick={() => onSelectFile(node)}
          style={{ paddingLeft: `${22 + depth * 12}px` }}
          className={`w-full text-left py-1 pr-2 flex items-center gap-1.5 text-[11.5px] rounded-md truncate transition ${
            isActive
              ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
              : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/70 hover:text-[var(--text-primary)]'
          }`}
        >
          {fileIcon(node.name)}
          <span className="truncate">{node.name}</span>
        </button>
      );
    });

  return (
    <div
      className={
        embedded
          ? 'flex-1 h-full flex flex-col bg-[var(--bg-main)] overflow-hidden'
          : 'w-[228px] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-main)] flex flex-col h-full overflow-hidden'
      }
    >
      {/* Filter Input */}
      <div className="p-2 border-b border-[var(--border-subtle)] flex items-center gap-1 shrink-0">
        <div className="flex-1 relative">
          <Search className="w-3 h-3 text-[var(--text-muted)] absolute left-2 top-1/2 -translate-y-1/2 pointer-events-none" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选文件..."
            className="w-full pl-6 pr-2 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11px] focus:outline-none focus:border-[var(--border-strong)]"
          />
        </div>
        {onRefresh && (
          <button
            type="button"
            onClick={onRefresh}
            className="p-1 rounded-md text-[var(--text-muted)] hover:bg-[var(--bg-surface)] hover:text-[var(--text-primary)]"
            title="刷新"
          >
            <RefreshCw className={`w-3 h-3 ${loading ? 'animate-spin' : ''}`} />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-1.5 space-y-2 text-xs">
        {/* 已更改的文件 */}
        {changedFiles.length > 0 && (
          <div>
            <button
              type="button"
              onClick={() => setChangedOpen((v) => !v)}
              className="w-full px-1.5 py-1 flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
            >
              {changedOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
              <span>已更改的文件 ({changedFiles.length})</span>
            </button>
            {changedOpen && (
              <div className="space-y-0.5 mt-0.5">
                {changedFiles.map((f) => {
                  const name = f.path.split('/').pop() || f.path;
                  return (
                    <button
                      key={f.path}
                      type="button"
                      onClick={() =>
                        onSelectChangedFile
                          ? onSelectChangedFile(f.path)
                          : onSelectFile({ name, path: f.path, type: 'file' })
                      }
                      className="w-full text-left px-2 py-1 rounded-md hover:bg-[var(--bg-surface)] flex items-center gap-1.5 text-[11px]"
                      title={f.path}
                    >
                      {fileIcon(name)}
                      <span className="truncate flex-1 text-[var(--text-primary)]">{name}</span>
                      <span className="font-mono text-[10px] shrink-0">
                        <span className="text-emerald-600 dark:text-emerald-400">+{f.additions ?? 0}</span>{' '}
                        <span className="text-rose-600 dark:text-rose-400">-{f.deletions ?? 0}</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}

        {/* 所有文件 */}
        <div>
          <button
            type="button"
            onClick={() => setAllOpen((v) => !v)}
            className="w-full px-1.5 py-1 flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] hover:text-[var(--text-primary)]"
          >
            {allOpen ? <ChevronDown className="w-3 h-3" /> : <ChevronRight className="w-3 h-3" />}
            <span>所有文件</span>
          </button>
          {allOpen && (
            <div className="mt-0.5">
              {filteredTree.length === 0 ? (
                <div className="px-2 py-1 text-[11px] text-[var(--text-muted)]">无匹配文件</div>
              ) : (
                renderNodes(filteredTree)
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
