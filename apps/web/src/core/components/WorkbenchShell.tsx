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
    <aside className="flex h-full w-96 shrink-0 flex-col border-l border-zinc-800 bg-zinc-950">
      <div className="flex items-center gap-1 border-b border-zinc-800 px-3 py-2">
        <button
          type="button"
          data-testid="workbench-tab"
          onClick={() => setActiveTab('canvas')}
          className={`rounded-md px-2.5 py-1 text-xs ${
            activeTab === 'canvas' ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400 hover:text-zinc-200'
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
            className={`rounded-md px-2.5 py-1 text-xs ${
              activeTab === panel.id
                ? 'bg-zinc-800 text-zinc-100'
                : 'text-zinc-400 hover:text-zinc-200'
            }`}
          >
            {panel.label}
          </button>
        ))}
        <button
          type="button"
          onClick={onClose}
          className="ml-auto rounded p-1 text-zinc-400 hover:bg-zinc-800 hover:text-zinc-100"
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
              <span className="text-sm font-medium text-zinc-100">{artifact.title}</span>
              <span className="rounded bg-zinc-800 px-1.5 py-0.5 text-[11px] text-zinc-400">
                {artifact.language}
              </span>
            </div>
            <pre className="overflow-x-auto rounded-lg border border-zinc-800 bg-zinc-900 p-3 font-mono text-xs leading-relaxed text-zinc-200">
              {artifact.content}
            </pre>
          </div>
        ) : (
          <div className="flex h-full flex-col items-center justify-center text-center text-xs text-zinc-500">
            <p className="mb-1 text-zinc-300">右侧工作台插槽已就绪</p>
            <p>Phase 2 的 Files / Diff / Canvas / Browser / Terminal 切片将直接注册到此容器。</p>
          </div>
        )}
      </div>
    </aside>
  );
}
