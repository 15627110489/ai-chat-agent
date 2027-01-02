import type { CodexStatus } from '@app/contracts';
import { ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { apiClient } from '../../../core/api/client';
import { canGoBack, canGoForward, useNavHistoryStore } from '../historyStore';

type MenuKey = 'file' | 'edit' | 'view' | 'help' | null;

interface DesktopTitleBarProps {
  onNewSession: () => void;
  onOpenDirectoryProject: (dirPath: string) => void;
  onOpenSettings: () => void;
  onToggleSidebar: () => void;
  onToggleWorkbench: () => void;
  onToggleTheme: () => void;
  onNavigateSession: (sessionId: string) => void;
}

const SHORTCUTS: ReadonlyArray<{ keys: string; desc: string }> = [
  { keys: 'Ctrl + N', desc: '新建对话' },
  { keys: 'Ctrl + B', desc: '切换侧边栏' },
  { keys: 'Ctrl + ,', desc: '打开设置' },
  { keys: 'Ctrl + + / - / 0', desc: '界面放大 / 缩小 / 重置' },
  { keys: 'Alt + Space', desc: '唤起 Quick Chat 悬浮窗' },
  { keys: 'F11', desc: '切换全屏' },
];

export function DesktopTitleBar({
  onNewSession,
  onOpenDirectoryProject,
  onOpenSettings,
  onToggleSidebar,
  onToggleWorkbench,
  onToggleTheme,
  onNavigateSession,
}: DesktopTitleBarProps) {
  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [statusModal, setStatusModal] = useState<CodexStatus | null>(null);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const { stack, index, back, forward } = useNavHistoryStore();

  useEffect(() => {
    if (!openMenu) return;
    const onDown = (event: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(event.target as Node)) setOpenMenu(null);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, [openMenu]);

  if (typeof window === 'undefined' || !window.desktopApi) {
    return null;
  }

  const api = window.desktopApi;
  const runAndClose = (fn: () => unknown) => {
    setOpenMenu(null);
    void fn();
  };

  const menuBtn = (key: Exclude<MenuKey, null>, label: string) => (
    <button
      type="button"
      onClick={() => setOpenMenu((prev) => (prev === key ? null : key))}
      className={`rounded-[var(--radius-xs)] px-2 py-0.5 text-[12px] transition ${
        openMenu === key
          ? 'bg-[var(--bg-surface-active)] text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      {label}
    </button>
  );

  const itemClass =
    'flex w-full items-center justify-between rounded-[var(--radius-xs)] px-2.5 py-1.5 text-left text-[12px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]';

  return (
    <>
      <div
        ref={menuRef}
        data-testid="desktop-titlebar"
        className="flex h-8 shrink-0 items-center gap-1 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)] px-2 pr-36 text-[12px] select-none"
      >
        <button
          type="button"
          disabled={!canGoBack(stack, index)}
          onClick={() => {
            const target = back();
            if (target) onNavigateSession(target);
          }}
          title="后退"
          className="rounded-[var(--radius-xs)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-30"
        >
          <ChevronLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          disabled={!canGoForward(stack, index)}
          onClick={() => {
            const target = forward();
            if (target) onNavigateSession(target);
          }}
          title="前进"
          className="rounded-[var(--radius-xs)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] disabled:opacity-30"
        >
          <ChevronRight className="h-3.5 w-3.5" />
        </button>

        <div className="relative ml-1 flex items-center gap-0.5">
          {menuBtn('file', '文件')}
          {menuBtn('edit', '编辑')}
          {menuBtn('view', '视图')}
          {menuBtn('help', '帮助')}

          {openMenu ? (
            <div className="absolute top-full left-0 z-[var(--z-popover)] mt-1 w-48 rounded-[var(--radius-md)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-1 shadow-[var(--shadow-md)]">
              {openMenu === 'file' ? (
                <>
                  <button type="button" onClick={() => runAndClose(onNewSession)} className={itemClass}>
                    <span>新建聊天</span><span className="text-[11px] text-[var(--text-tertiary)]">Ctrl+N</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      runAndClose(async () => {
                        const dir = await api.pickWorkspaceDirectory();
                        if (dir) onOpenDirectoryProject(dir);
                      })
                    }
                    className={itemClass}
                  >
                    <span>打开项目文件夹…</span>
                  </button>
                  <button type="button" onClick={() => runAndClose(onOpenSettings)} className={itemClass}>
                    <span>设置</span><span className="text-[11px] text-[var(--text-tertiary)]">Ctrl+,</span>
                  </button>
                  <button type="button" onClick={() => runAndClose(() => api.windowControl('close'))} className={itemClass}>
                    <span>退出</span>
                  </button>
                </>
              ) : openMenu === 'edit' ? (
                <>
                  <button type="button" onClick={() => runAndClose(() => { document.execCommand('undo'); })} className={itemClass}>撤销</button>
                  <button type="button" onClick={() => runAndClose(() => { document.execCommand('redo'); })} className={itemClass}>重做</button>
                  <button type="button" onClick={() => runAndClose(() => { document.execCommand('cut'); })} className={itemClass}>剪切</button>
                  <button type="button" onClick={() => runAndClose(() => { document.execCommand('copy'); })} className={itemClass}>复制</button>
                  <button type="button" onClick={() => runAndClose(() => { document.execCommand('paste'); })} className={itemClass}>粘贴</button>
                  <button type="button" onClick={() => runAndClose(() => { document.execCommand('selectAll'); })} className={itemClass}>全选</button>
                </>
              ) : openMenu === 'view' ? (
                <>
                  <button type="button" onClick={() => runAndClose(() => api.setZoomAction('reset'))} className={itemClass}>实际大小</button>
                  <button type="button" onClick={() => runAndClose(() => api.setZoomAction('in'))} className={itemClass}>放大</button>
                  <button type="button" onClick={() => runAndClose(() => api.setZoomAction('out'))} className={itemClass}>缩小</button>
                  <button type="button" onClick={() => runAndClose(onToggleSidebar)} className={itemClass}>切换侧边栏</button>
                  <button type="button" onClick={() => runAndClose(onToggleWorkbench)} className={itemClass}>切换右侧工作台</button>
                  <button type="button" onClick={() => runAndClose(onToggleTheme)} className={itemClass}>切换深浅主题</button>
                  <button type="button" onClick={() => runAndClose(() => api.toggleFullScreen())} className={itemClass}>切换全屏</button>
                </>
              ) : (
                <>
                  <button type="button" onClick={() => runAndClose(() => setShortcutsOpen(true))} className={itemClass}>键盘快捷键速查</button>
                  <button
                    type="button"
                    onClick={() => runAndClose(async () => setStatusModal(await apiClient.codexStatus()))}
                    className={itemClass}
                  >
                    引擎连接状态
                  </button>
                </>
              )}
            </div>
          ) : null}
        </div>
      </div>

      {shortcutsOpen ? (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--bg-overlay)] p-4">
          <div className="w-full max-w-md rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4 shadow-[var(--shadow-lg)]">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--text-primary)]">键盘快捷键</span>
              <button type="button" onClick={() => setShortcutsOpen(false)}><X className="h-4 w-4 text-[var(--text-tertiary)]" /></button>
            </div>
            <div className="divide-y divide-[var(--border-subtle)] text-[12.5px]">
              {SHORTCUTS.map((s) => (
                <div key={s.keys} className="flex justify-between py-2">
                  <span className="text-[var(--text-secondary)]">{s.desc}</span>
                  <kbd className="rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-1.5 py-0.5 font-mono text-[11px]">{s.keys}</kbd>
                </div>
              ))}
            </div>
          </div>
        </div>
      ) : null}

      {statusModal ? (
        <div className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--bg-overlay)] p-4">
          <div className="w-full max-w-sm rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-4 shadow-[var(--shadow-lg)]">
            <div className="mb-3 flex items-center justify-between">
              <span className="text-sm font-semibold text-[var(--text-primary)]">引擎连接状态</span>
              <button type="button" onClick={() => setStatusModal(null)}><X className="h-4 w-4 text-[var(--text-tertiary)]" /></button>
            </div>
            <div className="space-y-1.5 text-[12.5px] text-[var(--text-secondary)]">
              <div>可用：{statusModal.available ? '是' : '否'}</div>
              <div>版本：{statusModal.version || '-'}</div>
              <div>认证：{statusModal.authenticated ? '已认证' : '未认证'}</div>
              <div>类型：{statusModal.account_type}</div>
            </div>
          </div>
        </div>
      ) : null}
    </>
  );
}
