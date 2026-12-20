import React, { useEffect, useState } from 'react';
import { Download, ExternalLink, Image as ImageIcon, PanelLeftOpen, Search, Sparkles, X } from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type { LibraryItem } from '../types';

interface LibraryViewProps {
  onSelectSession: (sessionId: string) => void;
  onCreateImageChat: () => void;
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  onSelectSession,
  onCreateImageChat,
}) => {
  const { sidebarOpen, setSidebarOpen } = useAppStore();
  const [items, setItems] = useState<LibraryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [query, setQuery] = useState('');
  const [previewItem, setPreviewItem] = useState<LibraryItem | null>(null);

  useEffect(() => {
    setLoading(true);
    api
      .listMediaLibrary()
      .then(setItems)
      .catch(() => setItems([]))
      .finally(() => setLoading(false));
  }, []);

  const filtered = items.filter((item) => {
    const q = query.trim().toLowerCase();
    if (!q) return true;
    return (
      item.filename.toLowerCase().includes(q) ||
      item.session_title.toLowerCase().includes(q)
    );
  });

  return (
    <main className="flex-1 flex flex-col min-w-0 h-full bg-[var(--bg-main)] overflow-y-auto">
      <header className="h-12 shrink-0 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {!sidebarOpen && (
            <button
              type="button"
              onClick={() => setSidebarOpen(true)}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
            >
              <PanelLeftOpen className="w-4 h-4" />
            </button>
          )}
          <ImageIcon className="w-4 h-4 text-[var(--text-secondary)]" />
          <h1 className="text-sm font-semibold">Library</h1>
          <span className="text-xs text-[var(--text-muted)]">({filtered.length})</span>
        </div>

        <div className="flex items-center gap-2">
          <div className="relative">
            <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索图片或会话..."
              className="pl-8 pr-3 py-1 rounded-full bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none w-48"
            />
          </div>
          <button
            type="button"
            onClick={onCreateImageChat}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
          >
            <Sparkles className="w-3.5 h-3.5" />
            Create image
          </button>
        </div>
      </header>

      <div className="flex-1 p-6 max-w-6xl w-full mx-auto">
        {loading ? (
          <div className="text-xs text-[var(--text-muted)] text-center py-20">加载图片库中...</div>
        ) : filtered.length === 0 ? (
          <div className="flex flex-col items-center justify-center py-24 text-center space-y-3">
            <div className="w-12 h-12 rounded-2xl bg-[var(--bg-surface)] flex items-center justify-center">
              <ImageIcon className="w-6 h-6 text-[var(--text-muted)]" />
            </div>
            <div className="text-sm font-medium">还没有图片素材</div>
            <p className="text-xs text-[var(--text-muted)] max-w-sm">
              在任意对话中上传图片或使用「Create image」生成的图像，都会自动汇总到这里。
            </p>
            <button
              type="button"
              onClick={onCreateImageChat}
              className="mt-1 px-4 py-2 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
            >
              去生成一张图片
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 gap-4">
            {filtered.map((item) => (
              <div
                key={item.id}
                onClick={() => setPreviewItem(item)}
                className="group relative rounded-2xl overflow-hidden border border-[var(--border-subtle)] bg-[var(--bg-surface)] cursor-pointer aspect-square"
              >
                <img
                  src={item.url}
                  alt={item.filename}
                  loading="lazy"
                  className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-200"
                />
                <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/75 via-black/30 to-transparent p-2.5 opacity-0 group-hover:opacity-100 transition">
                  <div className="text-xs text-white font-medium truncate">{item.session_title}</div>
                  <div className="text-[10px] text-white/75 truncate">{item.filename}</div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Lightbox Modal */}
      {previewItem && (
        <div
          className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-6"
          onClick={() => setPreviewItem(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="max-w-4xl max-h-[88vh] bg-[var(--bg-main)] border border-[var(--border-strong)] rounded-2xl overflow-hidden flex flex-col shadow-2xl"
          >
            <div className="px-4 py-3 border-b border-[var(--border-subtle)] flex items-center justify-between gap-4">
              <div className="min-w-0">
                <div className="text-sm font-medium truncate">{previewItem.session_title}</div>
                <div className="text-[11px] text-[var(--text-muted)] truncate">
                  {previewItem.filename}
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                {previewItem.session_id && (
                  <button
                    type="button"
                    onClick={() => {
                      const sid = previewItem.session_id!;
                      setPreviewItem(null);
                      onSelectSession(sid);
                    }}
                    className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    回到原对话
                  </button>
                )}
                <a
                  href={previewItem.url}
                  download={previewItem.filename}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                >
                  <Download className="w-3.5 h-3.5" />
                  下载
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewItem(null)}
                  className="p-1.5 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-surface)]"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="flex-1 overflow-auto bg-black/90 flex items-center justify-center p-4">
              <img
                src={previewItem.url}
                alt={previewItem.filename}
                className="max-w-full max-h-[72vh] object-contain rounded-lg"
              />
            </div>
          </div>
        </div>
      )}
    </main>
  );
};
