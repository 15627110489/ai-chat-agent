import type { SandboxMode } from '@app/contracts';
import { Columns2, Maximize2, Minimize2, Plus, Rows2, X } from 'lucide-react';
import type { ReactNode } from 'react';
import { slotRegistry } from '../../../core/slots/registry';
import { useWorkbenchStore, type WorkbenchTab } from '../store';
import { BrowserPanel } from './BrowserPanel';
import { NewPanelLauncher } from './NewPanelLauncher';
import { TerminalPanel } from './TerminalPanel';

interface SplitWorkbenchRailProps {
  projectId: string | null;
  sandboxMode: SandboxMode;
  renderEditor: () => ReactNode;
}

export function SplitWorkbenchRail({
  projectId,
  sandboxMode,
  renderEditor,
}: SplitWorkbenchRailProps) {
  const {
    open,
    widthPx,
    maximized,
    splitMode,
    tabs,
    activeTabId,
    secondaryTabId,
    setOpen,
    toggleMaximized,
    setSplitMode,
    openTab,
    selectTab,
    closeTab,
  } = useWorkbenchStore();

  if (!open) {
    return null;
  }

  const filesPanel = slotRegistry.getAll('workbench-panel').find((item) => item.id === 'files');
  const activeTab = tabs.find((t) => t.id === activeTabId) ?? null;
  const secondaryTab = tabs.find((t) => t.id === secondaryTabId) ?? null;

  const renderTabBody = (tab: WorkbenchTab | null) => {
    if (!tab || tab.kind === 'launcher') {
      return <NewPanelLauncher onOpenKind={(kind) => openTab(kind)} />;
    }
    if (tab.kind === 'editor') return renderEditor();
    if (tab.kind === 'files') {
      return filesPanel ? filesPanel.render() : <div className="p-4 text-xs text-[var(--text-tertiary)]">文件面板未就绪</div>;
    }
    if (tab.kind === 'terminal') {
      return <TerminalPanel projectId={projectId} sandboxMode={sandboxMode} />;
    }
    return <BrowserPanel />;
  };

  return (
    <aside
      data-testid="right-rail"
      style={maximized ? undefined : { width: `${widthPx}px` }}
      className={`flex h-full shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] ${
        maximized ? 'flex-1' : ''
      }`}
    >
      <div className="flex h-11 items-center gap-1 border-b border-[var(--border-subtle)] px-2">
        <div className="flex min-w-0 flex-1 items-center gap-1 overflow-x-auto">
          {tabs.map((tab) => {
            const active = tab.id === activeTabId;
            return (
              <div
                key={tab.id}
                className={`flex shrink-0 items-center gap-1 rounded-[var(--radius-sm)] px-2 py-1 text-[12px] ${
                  active
                    ? 'bg-[var(--bg-surface-active)] font-medium text-[var(--text-primary)]'
                    : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]'
                }`}
              >
                <button type="button" onClick={() => selectTab(tab.id)}>
                  {tab.title}
                </button>
                <button
                  type="button"
                  onClick={() => closeTab(tab.id)}
                  className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            );
          })}
          <button
            type="button"
            data-testid="workbench-new-tab-btn"
            onClick={() => openTab('launcher')}
            title="新建面板标签"
            className="flex h-6 w-6 shrink-0 items-center justify-center rounded-[var(--radius-xs)] text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex shrink-0 items-center gap-0.5">
          <button
            type="button"
            onClick={() => setSplitMode(splitMode === 'horizontal' ? 'single' : 'horizontal')}
            title="向右拆分"
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Columns2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={() => setSplitMode(splitMode === 'vertical' ? 'single' : 'vertical')}
            title="向下拆分"
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <Rows2 className="h-3.5 w-3.5" />
          </button>
          <button
            type="button"
            onClick={toggleMaximized}
            title={maximized ? '还原宽度' : '最大化面板'}
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            {maximized ? <Minimize2 className="h-3.5 w-3.5" /> : <Maximize2 className="h-3.5 w-3.5" />}
          </button>
          <button
            type="button"
            aria-label="关闭右侧工作台"
            onClick={() => setOpen(false)}
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      <div
        className={`flex min-h-0 flex-1 ${
          splitMode === 'horizontal'
            ? 'flex-row divide-x divide-[var(--border-subtle)]'
            : splitMode === 'vertical'
              ? 'flex-col divide-y divide-[var(--border-subtle)]'
              : 'flex-col'
        }`}
      >
        <div className="min-h-0 min-w-0 flex-1 overflow-auto p-3">{renderTabBody(activeTab)}</div>
        {splitMode !== 'single' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-auto p-3">{renderTabBody(secondaryTab)}</div>
        ) : null}
      </div>
    </aside>
  );
}
