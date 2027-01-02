import { ArrowLeft, ArrowRight, ExternalLink, Globe, RotateCw } from 'lucide-react';
import { useState, type KeyboardEvent } from 'react';
import { isAllowedBrowserPreviewUrl } from '../store';

export function BrowserPanel() {
  const [urlInput, setUrlInput] = useState('http://127.0.0.1:5173');
  const [activeUrl, setActiveUrl] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const navigate = async () => {
    const trimmed = urlInput.trim();
    if (!isAllowedBrowserPreviewUrl(trimmed)) {
      setError('安全策略仅允许加载 https:// 或本地 http://127.0.0.1 / http://localhost');
      setActiveUrl(null);
      return;
    }
    setError(null);
    if (typeof window !== 'undefined' && window.desktopApi) {
      const res = await window.desktopApi.embeddedBrowserNavigate(trimmed);
      if (!res.ok) {
        setError(res.error ?? '加载失败');
        return;
      }
    }
    setActiveUrl(trimmed);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'Enter') {
      event.preventDefault();
      void navigate();
    }
  };

  return (
    <div data-testid="browser-panel" className="flex h-full flex-col gap-2 text-xs">
      <div className="flex items-center gap-1">
        <button
          type="button"
          onClick={() => void window.desktopApi?.embeddedBrowserControl('back')}
          title="后退"
          className="rounded-[var(--radius-xs)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void window.desktopApi?.embeddedBrowserControl('forward')}
          title="前进"
          className="rounded-[var(--radius-xs)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => void window.desktopApi?.embeddedBrowserControl('reload')}
          title="刷新"
          className="rounded-[var(--radius-xs)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
        >
          <RotateCw className="h-3.5 w-3.5" />
        </button>
        <input
          value={urlInput}
          onChange={(e) => setUrlInput(e.target.value)}
          onKeyDown={handleKeyDown}
          placeholder="搜索或输入 URL（仅 https:// 或本地）"
          className="h-7 min-w-0 flex-1 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 text-[12px] text-[var(--text-primary)] outline-none focus:border-[var(--border-strong)]"
        />
        {activeUrl ? (
          <a
            href={activeUrl}
            target="_blank"
            rel="noreferrer"
            title="外部打开"
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        ) : null}
      </div>

      {error ? (
        <div className="rounded-[var(--radius-sm)] border border-[var(--status-danger)] bg-[var(--diff-del-bg)] px-2.5 py-2 text-[var(--diff-del-text)]">
          {error}
        </div>
      ) : null}

      <div className="flex flex-1 flex-col items-center justify-center rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4 text-center text-[var(--text-tertiary)]">
        <Globe className="mb-2 h-6 w-6 text-[var(--accent-codex)]" />
        {activeUrl ? (
          <>
            <div className="mb-1 font-medium text-[var(--text-primary)]">受控预览已导航</div>
            <div className="break-all font-mono text-[11px]">{activeUrl}</div>
            <div className="mt-2 text-[11px]">
              {typeof window !== 'undefined' && window.desktopApi
                ? 'Electron WebContentsView 沙盒隔离已启用'
                : '纯 Web 模式已执行协议白名单校验'}
            </div>
          </>
        ) : (
          <div>输入 HTTPS 或本地 `127.0.0.1` / `localhost` 地址并回车</div>
        )}
      </div>
    </div>
  );
}
