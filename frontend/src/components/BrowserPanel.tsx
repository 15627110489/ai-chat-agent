import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ExternalLink,
  Globe,
  Loader2,
  MessageSquarePlus,
  Monitor,
  MonitorSmartphone,
  RotateCw,
  Send,
  Smartphone,
  Tablet,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { BrowserPageData } from '../types';

type ViewportMode = 'responsive' | 'desktop' | 'tablet' | 'mobile';
type RenderMode = 'live' | 'reader';

interface BrowserPanelProps {
  url: string;
  onNavigate: (url: string, title?: string) => void;
  onAskAboutPage?: (payload: {
    url: string;
    title: string;
    comment: string;
    excerpt?: string;
  }) => void;
}

const QUICK_LINKS = [
  { label: 'Local App', url: 'http://127.0.0.1:5173' },
  { label: 'API Docs', url: 'http://127.0.0.1:8000/docs' },
  { label: 'GitHub', url: 'https://github.com' },
  { label: 'Python Docs', url: 'https://docs.python.org/3/' },
];

function normalizeInputUrl(raw: string): string {
  const s = raw.trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (/^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(s)) return `http://${s}`;
  if (/^[^\s]+\.[^\s]+/.test(s) && !s.includes(' ')) return `https://${s}`;
  return `https://duckduckgo.com/?q=${encodeURIComponent(s)}`;
}

function isLocalUrl(url: string): boolean {
  try {
    const h = new URL(url).hostname;
    return h === 'localhost' || h === '127.0.0.1';
  } catch {
    return false;
  }
}

export const BrowserPanel: React.FC<BrowserPanelProps> = ({
  url,
  onNavigate,
  onAskAboutPage,
}) => {
  const [address, setAddress] = useState(url);
  const [history, setHistory] = useState<string[]>(url ? [url] : []);
  const [historyIdx, setHistoryIdx] = useState(url ? 0 : -1);
  const [mode, setMode] = useState<RenderMode>(() => (url && !isLocalUrl(url) ? 'reader' : 'live'));
  const [viewport, setViewport] = useState<ViewportMode>('responsive');
  const [deviceToolbarOpen, setDeviceToolbarOpen] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  const [loading, setLoading] = useState(false);
  const [pageData, setPageData] = useState<BrowserPageData | null>(null);
  const [autoFallbackNotice, setAutoFallbackNotice] = useState(false);

  const [annotateOpen, setAnnotateOpen] = useState(false);
  const [annotateText, setAnnotateText] = useState('');
  const readerRef = useRef<HTMLDivElement>(null);

  const loadPageMetadata = useCallback(
    async (targetUrl: string) => {
      if (!targetUrl) {
        setPageData(null);
        setAutoFallbackNotice(false);
        return;
      }
      if (isLocalUrl(targetUrl)) {
        setMode('live');
        setAutoFallbackNotice(false);
        setPageData(null);
        return;
      }
      setLoading(true);
      setAutoFallbackNotice(false);
      try {
        const data = await api.fetchBrowserPage(targetUrl);
        setPageData(data);
        if (data.title) onNavigate(targetUrl, data.title);
        if (data.ok && !data.frameable) {
          setMode('reader');
          setAutoFallbackNotice(true);
        } else if (data.ok && data.frameable) {
          setMode('live');
        } else {
          setMode('reader');
        }
      } catch (err) {
        setPageData({
          ok: false,
          url: targetUrl,
          final_url: targetUrl,
          title: targetUrl,
          status_code: 0,
          content_type: '',
          frameable: false,
          favicon_url: '',
          reader_html: '',
          text_excerpt: '',
          error: err instanceof Error ? err.message : String(err),
        });
        setMode('reader');
      } finally {
        setLoading(false);
      }
    },
    [onNavigate]
  );

  useEffect(() => {
    setAddress(url);
    if (url) {
      setHistory((prev) => {
        if (prev[historyIdx] === url) return prev;
        const sliced = prev.slice(0, historyIdx + 1);
        const next = [...sliced, url];
        setHistoryIdx(next.length - 1);
        return next;
      });
      loadPageMetadata(url);
    } else {
      setPageData(null);
      setAutoFallbackNotice(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [url]);

  const navigateTo = (raw: string) => {
    const nextUrl = normalizeInputUrl(raw);
    if (!nextUrl) return;
    setAddress(nextUrl);
    onNavigate(nextUrl);
  };

  const handleBack = () => {
    if (historyIdx <= 0) return;
    const nextIdx = historyIdx - 1;
    setHistoryIdx(nextIdx);
    const target = history[nextIdx];
    setAddress(target);
    onNavigate(target);
  };

  const handleForward = () => {
    if (historyIdx >= history.length - 1) return;
    const nextIdx = historyIdx + 1;
    setHistoryIdx(nextIdx);
    const target = history[nextIdx];
    setAddress(target);
    onNavigate(target);
  };

  const handleReload = () => {
    if (!url) return;
    setReloadKey((k) => k + 1);
    loadPageMetadata(url);
  };

  const handleReaderClick = (e: React.MouseEvent<HTMLDivElement>) => {
    const target = (e.target as HTMLElement)?.closest('a');
    if (!target) return;
    const href = target.getAttribute('href') || '';
    if (!href || href.startsWith('#')) return;
    e.preventDefault();
    try {
      const resolved = new URL(href, pageData?.final_url || url).toString();
      if (/^https?:\/\//i.test(resolved)) {
        navigateTo(resolved);
      }
    } catch {
      // ignore invalid link
    }
  };

  const handleSubmitAnnotate = (e: React.FormEvent) => {
    e.preventDefault();
    const comment = annotateText.trim();
    if (!comment || !onAskAboutPage || !url) return;
    onAskAboutPage({
      url: pageData?.final_url || url,
      title: pageData?.title || url,
      comment,
      excerpt: pageData?.text_excerpt?.slice(0, 1200),
    });
    setAnnotateText('');
    setAnnotateOpen(false);
  };

  const viewportStyle: React.CSSProperties =
    viewport === 'desktop'
      ? { width: '1280px', maxWidth: '100%' }
      : viewport === 'tablet'
        ? { width: '768px', maxWidth: '100%' }
        : viewport === 'mobile'
          ? { width: '390px', maxWidth: '100%' }
          : { width: '100%' };

  return (
    <div className="flex flex-col h-full w-full bg-[var(--bg-main)] min-h-0">
      {/* Navigation Bar */}
      <div className="px-2.5 py-2 border-b border-[var(--border-subtle)] flex items-center gap-1.5 shrink-0">
        <button
          type="button"
          onClick={handleBack}
          disabled={historyIdx <= 0}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 transition"
          title="后退"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleForward}
          disabled={historyIdx >= history.length - 1}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 transition"
          title="前进"
        >
          <ArrowRight className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={handleReload}
          disabled={!url}
          className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] disabled:opacity-30 transition"
          title="刷新"
        >
          {loading ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin" />
          ) : (
            <RotateCw className="w-3.5 h-3.5" />
          )}
        </button>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            navigateTo(address);
          }}
          className="flex-1 min-w-0 flex items-center gap-1.5 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] focus-within:border-[var(--border-strong)]"
        >
          <Globe className="w-3 h-3 text-[var(--text-muted)] shrink-0" />
          <input
            type="text"
            value={address}
            onChange={(e) => setAddress(e.target.value)}
            placeholder="Search or enter a URL"
            className="flex-1 min-w-0 py-0.5 bg-transparent text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <button
            type="button"
            onClick={() => setMode((m) => (m === 'live' ? 'reader' : 'live'))}
            className={`px-1.5 py-0.5 rounded-full text-[10px] font-medium shrink-0 transition ${
              mode === 'reader'
                ? 'bg-[var(--bg-main)] text-[var(--text-primary)] shadow-sm'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
            title={mode === 'live' ? '当前 Live iframe，点击切换 Reader 阅读器' : '当前 Reader 阅读器，点击切换 Live iframe'}
          >
            {mode === 'live' ? 'Live' : 'Reader'}
          </button>
        </form>

        {url && onAskAboutPage && (
          <button
            type="button"
            onClick={() => setAnnotateOpen((v) => !v)}
            className={`p-1.5 rounded-lg transition shrink-0 ${
              annotateOpen
                ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
            }`}
            title="Annotate / Ask ChatGPT"
          >
            <MessageSquarePlus className="w-3.5 h-3.5" />
          </button>
        )}

        {url && (
          <button
            type="button"
            onClick={() => {
              setDeviceToolbarOpen((v) => {
                if (v) setViewport('responsive');
                return !v;
              });
            }}
            className={`p-1.5 rounded-lg transition shrink-0 ${
              deviceToolbarOpen
                ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]'
            }`}
            title="Toggle device toolbar"
          >
            <MonitorSmartphone className="w-3.5 h-3.5" />
          </button>
        )}

        {url && (
          <a
            href={url}
            target="_blank"
            rel="noreferrer"
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)] transition shrink-0"
            title="Open in external browser"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </a>
        )}
      </div>

      {/* Optional Device Toolbar (only visible when toggled ON) */}
      {url && deviceToolbarOpen && (
        <div className="px-2.5 py-1.5 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/40 flex items-center justify-center gap-1 shrink-0">
          {(
            [
              { id: 'responsive', label: 'Responsive', icon: Globe },
              { id: 'desktop', label: 'Laptop', icon: Monitor },
              { id: 'tablet', label: 'iPad Air', icon: Tablet },
              { id: 'mobile', label: 'iPhone 15 Pro', icon: Smartphone },
            ] as const
          ).map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setViewport(item.id)}
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] transition ${
                  viewport === item.id
                    ? 'bg-[var(--bg-main)] text-[var(--text-primary)] border border-[var(--border-subtle)] font-medium'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Icon className="w-3 h-3" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      )}

      {/* Auto-fallback Notice Banner */}
      {autoFallbackNotice && mode === 'reader' && (
        <div className="px-3 py-1.5 bg-amber-500/10 border-b border-amber-500/20 text-[11px] text-amber-700 dark:text-amber-300 flex items-center justify-between gap-2 shrink-0">
          <span className="truncate">
            该网站禁止 iframe 嵌入，已自动切换为内置阅读器视图
          </span>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setMode('live')}
              className="underline hover:opacity-80"
            >
              尝试 Live
            </button>
            <button
              type="button"
              onClick={() => setAutoFallbackNotice(false)}
              className="opacity-70 hover:opacity-100"
            >
              <X className="w-3 h-3" />
            </button>
          </div>
        </div>
      )}

      {/* Annotate / Ask ChatGPT Bar */}
      {annotateOpen && url && onAskAboutPage && (
        <form
          onSubmit={handleSubmitAnnotate}
          className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]/70 flex items-center gap-2 shrink-0"
        >
          <input
            type="text"
            autoFocus
            value={annotateText}
            onChange={(e) => setAnnotateText(e.target.value)}
            placeholder="对当前网页提问或添加批注，将连同页面上下文发送到对话..."
            className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[var(--border-strong)]"
          />
          <button
            type="submit"
            disabled={!annotateText.trim()}
            className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-40 text-xs font-medium shrink-0"
          >
            <Send className="w-3 h-3" />
            <span>发送</span>
          </button>
        </form>
      )}

      {/* Main Content Area */}
      <div
        className={`flex-1 min-h-0 overflow-auto flex justify-center ${
          deviceToolbarOpen && viewport !== 'responsive' ? 'bg-[var(--bg-sidebar)]/40 p-3' : 'bg-[var(--bg-main)] p-0'
        }`}
      >
        {!url ? (
          <div className="w-full max-w-md my-auto p-6 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-sm space-y-4">
            <div className="flex items-center gap-2.5">
              <div className="w-9 h-9 rounded-xl bg-[var(--bg-surface)] flex items-center justify-center">
                <Globe className="w-5 h-5 text-[var(--text-primary)]" />
              </div>
              <div>
                <h3 className="text-sm font-semibold text-[var(--text-primary)]">内置浏览器</h3>
                <p className="text-[11px] text-[var(--text-muted)]">
                  在右侧直接预览网页、本地服务或文档
                </p>
              </div>
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                navigateTo(address);
              }}
              className="flex gap-2"
            >
              <input
                type="text"
                autoFocus
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="输入网址或搜索关键词..."
                className="flex-1 px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[var(--border-strong)]"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium shrink-0"
              >
                打开
              </button>
            </form>
            <div className="flex flex-wrap gap-2 pt-1">
              {QUICK_LINKS.map((item) => (
                <button
                  key={item.url}
                  type="button"
                  onClick={() => navigateTo(item.url)}
                  className="px-3 py-1.5 rounded-full border border-[var(--border-subtle)] bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)] transition"
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ) : mode === 'live' ? (
          <div
            style={viewportStyle}
            className={`h-full bg-white overflow-hidden transition-all ${
              deviceToolbarOpen && viewport !== 'responsive'
                ? 'rounded-xl border border-[var(--border-strong)] shadow-md'
                : 'border-0 rounded-none'
            }`}
          >
            <iframe
              key={`${url}-${reloadKey}`}
              src={url}
              title={pageData?.title || url}
              sandbox="allow-scripts allow-same-origin allow-forms allow-popups"
              className="w-full h-full border-0 bg-white"
            />
          </div>
        ) : (
          <div
            style={viewportStyle}
            className={`min-h-full h-fit bg-[var(--bg-main)] p-6 overflow-x-auto transition-all ${
              deviceToolbarOpen && viewport !== 'responsive'
                ? 'rounded-xl border border-[var(--border-strong)] shadow-md'
                : 'border-0 rounded-none'
            }`}
          >
            {loading ? (
              <div className="py-12 flex flex-col items-center justify-center gap-2 text-xs text-[var(--text-muted)]">
                <Loader2 className="w-5 h-5 animate-spin" />
                <span>正在加载网页内容...</span>
              </div>
            ) : pageData && !pageData.ok ? (
              <div className="py-10 text-center space-y-2">
                <p className="text-sm font-medium text-rose-500">无法加载网页</p>
                <p className="text-xs text-[var(--text-muted)] break-all">
                  {pageData.error || '请检查网络连接或 URL 是否正确'}
                </p>
                <a
                  href={url}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--bg-surface)] text-xs text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
                >
                  <ExternalLink className="w-3 h-3" />
                  <span>在外部浏览器打开</span>
                </a>
              </div>
            ) : pageData ? (
              <div className="space-y-3">
                <div className="pb-3 border-b border-[var(--border-subtle)]">
                  <h2 className="text-base font-semibold text-[var(--text-primary)] leading-snug">
                    {pageData.title}
                  </h2>
                  <div className="text-[11px] text-[var(--text-muted)] truncate mt-0.5">
                    {pageData.final_url}
                  </div>
                </div>
                <div
                  ref={readerRef}
                  onClick={handleReaderClick}
                  className="markdown-body text-[13px] leading-relaxed [&_img]:max-w-full [&_img]:rounded-lg [&_a]:text-[#2563eb] [&_a]:underline"
                  dangerouslySetInnerHTML={{
                    __html: pageData.reader_html || '<p>页面没有可提取的正文内容。</p>',
                  }}
                />
              </div>
            ) : null}
          </div>
        )}
      </div>
    </div>
  );
};
