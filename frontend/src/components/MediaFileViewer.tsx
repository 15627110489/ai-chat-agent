import React, { useState } from 'react';
import {
  Check,
  Copy,
  Download,
  FolderTree,
  Maximize2,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';

interface MediaFileViewerProps {
  title: string;
  mediaType: 'image' | 'video' | 'audio' | 'pdf';
  src: string;
  filePath?: string;
  projectName?: string | null;
  fileSidebarOpen?: boolean;
  onToggleFileSidebar?: () => void;
}

export const MediaFileViewer: React.FC<MediaFileViewerProps> = ({
  title,
  mediaType,
  src,
  filePath,
  projectName,
  fileSidebarOpen,
  onToggleFileSidebar,
}) => {
  const [zoom, setZoom] = useState(1);
  const [copied, setCopied] = useState(false);

  const pathLabel = filePath
    ? projectName
      ? `${projectName} / ${filePath.replace(/\//g, ' / ')}`
      : filePath.replace(/\//g, ' / ')
    : title;

  const handleCopyPath = async () => {
    await navigator.clipboard.writeText(filePath || title);
    setCopied(true);
    setTimeout(() => setCopied(false), 1600);
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col bg-[var(--bg-main)]">
      {/* Breadcrumb Toolbar matching ChatGPT.exe Screenshot 2 */}
      <div className="h-10 px-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2 shrink-0 text-xs">
        <div className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)]/80 text-[11px] text-[var(--text-secondary)] truncate max-w-[70%]">
          {pathLabel}
        </div>

        <div className="flex items-center gap-0.5 shrink-0">
          {mediaType === 'image' && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.25, +(z - 0.25).toFixed(2)))}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                title="缩小"
              >
                <ZoomOut className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="px-1.5 py-1 rounded-lg text-[10.5px] font-mono text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                title="适应窗口"
              >
                {Math.round(zoom * 100)}%
              </button>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, +(z + 0.25).toFixed(2)))}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                title="放大"
              >
                <ZoomIn className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => setZoom(1)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
                title="重置"
              >
                <Maximize2 className="w-3 h-3" />
              </button>
            </>
          )}

          <button
            type="button"
            onClick={handleCopyPath}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
            title="复制路径"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-emerald-500" />
            ) : (
              <Copy className="w-3.5 h-3.5" />
            )}
          </button>

          <a
            href={src}
            download={title}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
            title="下载"
          >
            <Download className="w-3.5 h-3.5" />
          </a>

          {onToggleFileSidebar && (
            <button
              type="button"
              onClick={onToggleFileSidebar}
              className={`p-1.5 rounded-lg transition ${
                fileSidebarOpen
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
              }`}
              title="显示/隐藏右侧文件树"
            >
              <FolderTree className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      {/* Media Canvas */}
      <div className="flex-1 min-h-0 overflow-auto flex items-center justify-center p-4 bg-[var(--bg-main)]">
        {mediaType === 'image' && (
          <img
            src={src}
            alt={title}
            style={{ transform: `scale(${zoom})`, transformOrigin: 'center center' }}
            className="max-w-full max-h-full object-contain rounded-lg transition-transform"
          />
        )}

        {mediaType === 'video' && (
          <video
            src={src}
            controls
            playsInline
            className="max-w-full max-h-full rounded-xl bg-black shadow-sm"
          />
        )}

        {mediaType === 'audio' && (
          <div className="w-full max-w-md p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/50 space-y-3 text-center">
            <div className="text-sm font-medium text-[var(--text-primary)] truncate">{title}</div>
            <audio src={src} controls className="w-full" />
          </div>
        )}

        {mediaType === 'pdf' && (
          <iframe src={src} title={title} className="w-full h-full border-0 rounded-lg bg-white" />
        )}
      </div>
    </div>
  );
};
