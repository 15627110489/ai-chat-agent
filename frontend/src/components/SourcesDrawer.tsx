import React from 'react';
import { ExternalLink, Globe, X } from 'lucide-react';
import type { CitationSource } from '../types';

export type { CitationSource };

interface SourcesDrawerProps {
  sources: CitationSource[] | null;
  onClose: () => void;
  embedded?: boolean;
  onOpenUrl?: (url: string, title?: string) => void;
}

export const SourcesDrawer: React.FC<SourcesDrawerProps> = ({
  sources,
  onClose,
  embedded = false,
  onOpenUrl,
}) => {
  if (!sources || sources.length === 0) return null;

  return (
    <aside
      className={
        embedded
          ? 'w-full h-full flex-1 min-h-0 bg-[var(--bg-sidebar)] flex flex-col'
          : 'w-[340px] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex flex-col h-full'
      }
    >
      <div className="h-12 px-4 border-b border-[var(--border-subtle)] flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2 text-[13px] font-semibold">
          <Globe className="w-4 h-4" />
          <span>参考来源 ({sources.length})</span>
        </div>
        {!embedded && (
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      <div className="flex-1 overflow-y-auto p-3 space-y-2.5">
        {sources.map((src, idx) => {
          let host = src.url;
          try {
            host = new URL(src.url).hostname.replace(/^www\./, '');
          } catch {
            // keep raw
          }
          const cardContent = (
            <>
              <div className="flex items-center justify-between gap-2 text-[11px] text-[var(--text-muted)]">
                <span className="truncate font-mono">
                  [{idx + 1}] {host}
                </span>
                <a
                  href={src.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={(e) => e.stopPropagation()}
                  className="p-0.5 rounded hover:text-[var(--text-primary)] shrink-0"
                  title="在系统浏览器中打开"
                >
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
              <div className="text-xs font-medium leading-5 line-clamp-2 text-[var(--text-primary)]">
                {src.title || src.url}
              </div>
              {src.snippet && (
                <p className="text-[11px] text-[var(--text-secondary)] leading-4 line-clamp-3">
                  {src.snippet}
                </p>
              )}
            </>
          );

          return onOpenUrl ? (
            <button
              key={`${src.url}-${idx}`}
              type="button"
              onClick={() => onOpenUrl(src.url, src.title || host)}
              className="w-full text-left block p-3 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition space-y-1.5"
            >
              {cardContent}
            </button>
          ) : (
            <a
              key={`${src.url}-${idx}`}
              href={src.url}
              target="_blank"
              rel="noreferrer"
              className="block p-3 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-subtle)] hover:border-[var(--border-strong)] transition space-y-1.5"
            >
              {cardContent}
            </a>
          );
        })}
      </div>
    </aside>
  );
};
