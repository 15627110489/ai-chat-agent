import { useEffect, useRef, useState, type ReactNode } from 'react';
import {
  BookOpen, Columns2, FileCode2, FolderOpen, GitCompare, Globe, Maximize2,
  PanelRightClose, Plus, Terminal, X,
} from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

const icons = {
  new_tab: Plus, browser: Globe, files: FolderOpen, changes: GitCompare,
  output: FileCode2, sources: BookOpen, terminal: Terminal,
};
const widthKey = 'workbench.split.width';
const clamp = (value: number) => Math.min(72, Math.max(31, value));

export function RailFrame({ children }: { children: ReactNode }) {
  const {
    rightTabs, activeRightTabId, setActiveRightTab, closeRightTab,
    setRightRailOpen, openNewTab, sidebarOpen, setSidebarOpen,
  } = useAppStore();
  const [full, setFull] = useState(false);
  const [width, setWidth] = useState(() => clamp(Number(localStorage.getItem(widthKey)) || 51));
  const panel = useRef<HTMLElement>(null);
  const changeWidth = (next: number) => {
    setWidth(clamp(next));
    localStorage.setItem(widthKey, String(clamp(next)));
  };
  useEffect(() => {
    if (sidebarOpen && window.innerWidth < 1070 && window.innerWidth > 760) setSidebarOpen(false);
  }, []);
  useEffect(() => {
    panel.current?.querySelector('[aria-selected="true"]')?.scrollIntoView({block:'nearest', inline:'nearest'});
  }, [activeRightTabId]);
  useEffect(() => {
    if (!full) return;
    const restore = (event: KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.shiftKey && event.code === 'KeyB' && !event.repeat) {
        event.preventDefault();
        setFull(false);
      }
    };
    window.addEventListener('keydown', restore);
    return () => window.removeEventListener('keydown', restore);
  }, [full]);

  return (
    <aside ref={panel} className="workspace-rail" data-full={full} aria-label="右侧工作区"
      style={{ width: width + '%' }}>
      {!full && <div className="rail-divider" tabIndex={0} role="separator" aria-label="调整工作区宽度"
        aria-orientation="vertical" aria-valuemin={31} aria-valuemax={72} aria-valuenow={Math.round(width)}
        onKeyDown={event => {
          if (event.key === 'ArrowLeft' || event.key === 'ArrowRight') {
            event.preventDefault();
            changeWidth(width + (event.key === 'ArrowLeft' ? 3 : -3));
          } else if (event.key === 'Home') changeWidth(51);
        }}
        onDoubleClick={() => changeWidth(51)}
        onPointerDown={event => {
          if (event.button !== 0) return;
          event.preventDefault();
          event.currentTarget.setPointerCapture(event.pointerId);
        }}
        onPointerMove={event => {
          if (!event.currentTarget.hasPointerCapture(event.pointerId)) return;
          const bounds = panel.current?.parentElement?.getBoundingClientRect();
          if (bounds) setWidth(clamp((bounds.right - event.clientX) * 100 / bounds.width));
        }}
        onPointerUp={() => changeWidth(width)}
        title="拖动调整宽度，双击复位" />}
      <div className="rail-toolbar">
        <div className="rail-tabs" role="tablist" aria-label="工作区标签">
          {rightTabs.map((tab, index) => {
            const Icon = icons[tab.kind];
            const active = tab.id === activeRightTabId;
            return (
              <div key={tab.id} className="rail-tab" data-active={active}>
                <button type="button" role="tab" aria-selected={active} title={tab.title}
                  onClick={() => setActiveRightTab(tab.id)}
                  onKeyDown={event => {
                    if (event.key === 'Delete') closeRightTab(tab.id);
                    if (!['ArrowLeft', 'ArrowRight'].includes(event.key)) return;
                    event.preventDefault();
                    const next = (index + (event.key === 'ArrowLeft' ? -1 : 1) + rightTabs.length) % rightTabs.length;
                    setActiveRightTab(rightTabs[next].id);
                    panel.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]')[next]?.focus();
                  }}>
                  <Icon size={15}/><span>{tab.title}</span>
                </button>
                <button className="tab-close" title={'关闭 ' + tab.title} onClick={() => closeRightTab(tab.id)}>
                  <X size={12}/>
                </button>
              </div>
            );
          })}
        </div>
        <button title="新建标签页" onClick={openNewTab}><Plus size={17}/></button>
        <div className="flex-1" />
        <button title={full ? '返回分屏' : '进入全视图'} onClick={() => setFull(!full)}>
          {full ? <Columns2 size={16}/> : <Maximize2 size={15}/>}
        </button>
        <button title="关闭右侧栏" onClick={() => setRightRailOpen(false)}><PanelRightClose size={17}/></button>
      </div>
      <div className="rail-body" role="tabpanel">{children}</div>
    </aside>
  );
}
