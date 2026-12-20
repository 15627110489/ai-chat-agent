import React, { useEffect, useState } from 'react';
import {
  Brain,
  Clock,
  FolderKanban,
  Loader2,
  MessageSquare,
  Moon,
  Plug,
  Search,
  Server,
  Settings,
  Sparkles,
  SquarePen,
  Sun,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type { SearchHit } from '../types';

interface CommandPaletteProps {
  onSelectSession: (id: string) => void;
  onCreateSession: () => void;
}

export const CommandPalette: React.FC<CommandPaletteProps> = ({
  onSelectSession,
  onCreateSession,
}) => {
  const { activeModal, setActiveModal, sessions, theme, setTheme } = useAppStore();
  const [query, setQuery] = useState('');
  const [searchHits, setSearchHits] = useState<SearchHit[]>([]);
  const [searching, setSearching] = useState(false);

  useEffect(() => {
    if (activeModal !== 'command') return;
    const trimmed = query.trim();
    if (!trimmed) {
      setSearchHits([]);
      setSearching(false);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      api
        .searchSessions(trimmed)
        .then(setSearchHits)
        .catch(() => setSearchHits([]))
        .finally(() => setSearching(false));
    }, 180);
    return () => clearTimeout(timer);
  }, [query, activeModal]);

  if (activeModal !== 'command') return null;

  const close = () => {
    setQuery('');
    setSearchHits([]);
    setActiveModal(null);
  };

  const quickActions = [
    { label: 'New chat', icon: SquarePen, action: () => { close(); onCreateSession(); } },
    { label: 'Models & Providers', icon: Server, action: () => setActiveModal('providers') },
    { label: 'Explore GPTs', icon: Sparkles, action: () => setActiveModal('presets') },
    { label: 'Projects & RAG', icon: FolderKanban, action: () => setActiveModal('projects') },
    { label: 'Memories', icon: Brain, action: () => setActiveModal('memories') },
    { label: 'Connected apps & MCP', icon: Plug, action: () => setActiveModal('plugins') },
    { label: 'Automations', icon: Clock, action: () => setActiveModal('automations') },
    { label: 'Settings', icon: Settings, action: () => setActiveModal('settings') },
    {
      label: theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme',
      icon: theme === 'dark' ? Sun : Moon,
      action: () => {
        setTheme(theme === 'dark' ? 'light' : 'dark');
        close();
      },
    },
  ];

  const hasQuery = Boolean(query.trim());

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center pt-[13vh] bg-black/50 backdrop-blur-[2px] p-4"
      onClick={close}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-[var(--border-subtle)]">
          {searching ? (
            <Loader2 className="w-4 h-4 text-[var(--text-muted)] animate-spin" />
          ) : (
            <Search className="w-4 h-4 text-[var(--text-muted)]" />
          )}
          <input
            autoFocus
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Escape') close();
            }}
            placeholder="Search chats (支持全文检索历史消息内容)..."
            className="flex-1 bg-transparent text-sm text-[var(--text-primary)] placeholder-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="text-[10px] px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-[60vh] overflow-y-auto p-2 space-y-3">
          {hasQuery ? (
            <div>
              <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                全文搜索结果 ({searchHits.length})
              </div>
              {searchHits.length === 0 && !searching ? (
                <div className="px-3 py-6 text-xs text-center text-[var(--text-muted)]">
                  未找到包含「{query.trim()}」的对话或消息
                </div>
              ) : (
                searchHits.map((hit) => (
                  <button
                    key={hit.session_id}
                    type="button"
                    onClick={() => {
                      onSelectSession(hit.session_id);
                      close();
                    }}
                    className="w-full flex items-start gap-2.5 px-3 py-2 rounded-xl hover:bg-[var(--bg-surface)] transition text-left"
                  >
                    <MessageSquare className="w-4 h-4 text-[var(--text-muted)] shrink-0 mt-0.5" />
                    <div className="min-w-0 flex-1">
                      <div className="text-[13px] font-medium truncate">{hit.title}</div>
                      {hit.snippet && (
                        <div className="text-[11.5px] text-[var(--text-muted)] line-clamp-1 mt-0.5">
                          {hit.snippet}
                        </div>
                      )}
                    </div>
                  </button>
                ))
              )}
            </div>
          ) : (
            <>
              {sessions.length > 0 && (
                <div>
                  <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                    Recent chats
                  </div>
                  {sessions.slice(0, 6).map((s) => (
                    <button
                      key={s.id}
                      type="button"
                      onClick={() => {
                        onSelectSession(s.id);
                        close();
                      }}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition text-left"
                    >
                      <MessageSquare className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                      <span className="truncate flex-1">{s.title}</span>
                    </button>
                  ))}
                </div>
              )}

              <div>
                <div className="px-2.5 py-1 text-[11px] font-medium text-[var(--text-muted)]">
                  Quick actions
                </div>
                {quickActions.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onClick={item.action}
                      className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-[13px] text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition text-left"
                    >
                      <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
};
