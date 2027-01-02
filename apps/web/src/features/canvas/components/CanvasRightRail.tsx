import type { CanvasViewMode } from '@app/contracts';
import { Check, Copy, X } from 'lucide-react';
import { useEffect, useState, type KeyboardEvent, type MouseEvent } from 'react';
import { slotRegistry } from '../../../core/slots/registry';
import { clampRailWidth, computeSplitDiff, summarizeDiff } from '../diff';
import { useCanvasStore } from '../store';
import { SplitDiffViewer } from './SplitDiffViewer';

const VIEW_MODES: ReadonlyArray<{ mode: CanvasViewMode; label: string }> = [
  { mode: 'preview', label: '预览' },
  { mode: 'edit', label: '编辑' },
  { mode: 'diff', label: 'Split Diff' },
];

export function CanvasRightRail() {
  const {
    open,
    widthPx,
    viewMode,
    activeTab,
    documents,
    activeArtifactId,
    setViewMode,
    setActiveTab,
    setWidthPx,
    setOpen,
    updateDraftContent,
  } = useCanvasStore();

  const [viewportWidth, setViewportWidth] = useState(
    typeof window !== 'undefined' ? window.innerWidth : 1280,
  );
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    const onResize = () => setViewportWidth(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  if (!open) {
    return null;
  }

  const registeredPanels = slotRegistry.getAll('workbench-panel');
  const activePlugin = registeredPanels.find((item) => item.id === activeTab);
  const activeDoc = activeArtifactId ? (documents[activeArtifactId] ?? null) : null;
  const clampedWidth = clampRailWidth(widthPx, viewportWidth);

  const diffRows = activeDoc ? computeSplitDiff(activeDoc.originalContent, activeDoc.content) : [];
  const diffCounts = summarizeDiff(diffRows);

  const handleDragStart = (event: MouseEvent<HTMLDivElement>) => {
    event.preventDefault();
    const startX = event.clientX;
    const startWidth = clampedWidth;

    const onMove = (moveEvent: globalThis.MouseEvent) => {
      const nextWidth = startWidth + (startX - moveEvent.clientX);
      setWidthPx(clampRailWidth(nextWidth, window.innerWidth));
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleResizeKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key === 'ArrowLeft') {
      event.preventDefault();
      setWidthPx(clampRailWidth(clampedWidth + 24, viewportWidth));
    } else if (event.key === 'ArrowRight') {
      event.preventDefault();
      setWidthPx(clampRailWidth(clampedWidth - 24, viewportWidth));
    }
  };

  const handleCopy = () => {
    if (!activeDoc) return;
    void navigator.clipboard?.writeText(activeDoc.content);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  };

  return (
    <aside
      data-testid="right-rail"
      style={{ width: `${clampedWidth}px` }}
      className="relative flex h-full shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)]"
    >
      <div
        role="separator"
        tabIndex={0}
        aria-orientation="vertical"
        aria-label="调整右侧协作栏宽度"
        onMouseDown={handleDragStart}
        onKeyDown={handleResizeKeyDown}
        className="absolute inset-y-0 left-0 z-[var(--z-sticky)] w-1.5 -translate-x-1/2 cursor-col-resize hover:bg-[var(--border-strong)]"
      />

      <div className="flex h-11 items-center gap-1 border-b border-[var(--border-subtle)] px-3">
        <button
          type="button"
          data-testid="workbench-tab"
          onClick={() => setActiveTab('canvas')}
          className={`rounded-[var(--radius-xs)] px-2.5 py-1 text-xs ${
            activeTab === 'canvas'
              ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
              : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
          }`}
        >
          Canvas
        </button>
        {registeredPanels.map((panel) => (
          <button
            key={panel.id}
            type="button"
            data-testid="workbench-tab"
            onClick={() => setActiveTab(panel.id)}
            className={`rounded-[var(--radius-xs)] px-2.5 py-1 text-xs ${
              activeTab === panel.id
                ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {panel.label}
          </button>
        ))}
        <button
          type="button"
          aria-label="关闭右侧协作栏"
          onClick={() => setOpen(false)}
          className="ml-auto rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3">
        {activePlugin ? (
          activePlugin.render()
        ) : activeDoc ? (
          <div className="flex h-full flex-col gap-3">
            <div className="flex flex-wrap items-center gap-2">
              <span className="truncate text-sm font-medium text-[var(--text-primary)]">
                {activeDoc.title}
              </span>
              <span className="rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                {activeDoc.language}
              </span>
              <div className="ml-auto flex items-center gap-1">
                <button
                  type="button"
                  onClick={handleCopy}
                  className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[11px] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
                >
                  {copied ? (
                    <Check className="h-3 w-3 text-[var(--status-success)]" />
                  ) : (
                    <Copy className="h-3 w-3" />
                  )}
                  <span>{copied ? '已复制' : '复制'}</span>
                </button>
              </div>
            </div>

            <div className="flex items-center gap-1 rounded-[var(--radius-sm)] bg-[var(--bg-surface)] p-0.5 text-xs">
              {VIEW_MODES.map((item) => (
                <button
                  key={item.mode}
                  type="button"
                  onClick={() => setViewMode(item.mode)}
                  className={`flex-1 rounded-[var(--radius-xs)] px-2 py-1 font-medium transition ${
                    viewMode === item.mode
                      ? 'bg-[var(--bg-elevated)] text-[var(--text-primary)] shadow-[var(--shadow-sm)]'
                      : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <span>{item.label}</span>
                  {item.mode === 'diff' ? (
                    <span className="tabular-nums ml-1 font-mono text-[10px] text-[var(--text-tertiary)]">
                      +{diffCounts.added} -{diffCounts.removed}
                    </span>
                  ) : null}
                </button>
              ))}
            </div>

            {viewMode === 'preview' ? (
              <pre className="flex-1 overflow-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-code-block)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
                {activeDoc.content}
              </pre>
            ) : viewMode === 'edit' ? (
              <textarea
                aria-label="编辑 Canvas 内容"
                value={activeDoc.content}
                onChange={(e) => updateDraftContent(activeDoc.artifactId, e.target.value)}
                className="min-h-64 flex-1 resize-none rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-code-block)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
              />
            ) : (
              <SplitDiffViewer
                rows={diffRows}
                added={diffCounts.added}
                removed={diffCounts.removed}
              />
            )}
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[var(--text-tertiary)]">
            <p className="mb-1 text-[var(--text-primary)]">右侧协作栏已就绪</p>
            <p>支持 Canvas 编辑预览、Codex Split Diff 与 Phase 2 切片面板插槽。</p>
          </div>
        )}
      </div>
    </aside>
  );
}
