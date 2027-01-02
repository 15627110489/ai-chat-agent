import { X } from 'lucide-react';
import { useState } from 'react';
import { slotRegistry } from '../slots/registry';
import type { CanvasArtifact } from './MessageBubble';

interface WorkbenchShellProps {
  open: boolean;
  artifact: CanvasArtifact | null;
  onClose: () => void;
}

export function WorkbenchShell({ open, artifact, onClose }: WorkbenchShellProps) {
  const registeredPanels = slotRegistry.getAll('workbench-panel');
  const [activeTab, setActiveTab] = useState<string>('canvas');

  if (!open) {
    return null;
  }

  const activePlugin = registeredPanels.find((item) => item.id === activeTab);

  return (
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)]">
      <div className="flex items-center gap-1 border-b border-[var(--border-subtle)] px-3 py-2">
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
          onClick={onClose}
          className="ml-auto rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 overflow-auto p-3">
        {activePlugin ? (
          activePlugin.render()
        ) : artifact ? (
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <span className="text-sm font-medium text-[var(--text-primary)]">{artifact.title}</span>
              <span className="rounded-[var(--radius-xs)] bg-[var(--bg-surface)] px-1.5 py-0.5 text-[11px] text-[var(--text-secondary)]">
                {artifact.language}
              </span>
            </div>
            <pre className="overflow-x-auto rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-code-block)] p-3 font-mono text-xs leading-relaxed text-[var(--text-primary)]">
              {artifact.content}
            </pre>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-[var(--text-tertiary)]">
            <p className="mb-1 text-[var(--text-primary)]">右侧工作台插槽已就绪</p>
            <p>Phase 2 的 Files / Diff / Canvas / Browser / Terminal 切片将直接注册到此容器。</p>
          </div>
        )}
      </div>
    </aside>
  );
}
