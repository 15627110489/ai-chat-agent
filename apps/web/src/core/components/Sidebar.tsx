import type { SessionSummary } from '@app/contracts';
import { MessageSquarePlus, Pin, Settings, Trash2 } from 'lucide-react';

interface SidebarProps {
  sessions: SessionSummary[];
  currentSessionId: string | null;
  engineMode: string;
  onNewSession: () => void;
  onSelectSession: (sessionId: string) => void;
  onTogglePin: (session: SessionSummary) => void;
  onDeleteSession: (sessionId: string) => void;
  onOpenSettings: () => void;
}

export function Sidebar({
  sessions,
  currentSessionId,
  engineMode,
  onNewSession,
  onSelectSession,
  onTogglePin,
  onDeleteSession,
  onOpenSettings,
}: SidebarProps) {
  return (
    <aside className="flex h-full w-64 shrink-0 flex-col border-r border-zinc-800 bg-zinc-950">
      <div className="flex items-center justify-between border-b border-zinc-800 px-3 py-3">
        <div>
          <div className="text-sm font-semibold text-zinc-100">AI Chat Agent</div>
          <div className="text-[11px] text-zinc-500">
            引擎：{engineMode === 'mock' ? 'Mock 回放' : 'Codex SDK'}
          </div>
        </div>
        <button
          type="button"
          data-testid="new-session-button"
          onClick={onNewSession}
          title="新建对话"
          className="rounded-lg border border-zinc-800 bg-zinc-900 p-1.5 text-zinc-200 hover:bg-zinc-800"
        >
          <MessageSquarePlus className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-1 overflow-y-auto p-2">
        {sessions.map((session) => {
          const active = session.id === currentSessionId;
          return (
            <div
              key={session.id}
              data-testid="session-item"
              className={`group flex items-center gap-1 rounded-lg px-2.5 py-2 text-xs transition ${
                active
                  ? 'bg-zinc-800 text-zinc-100'
                  : 'text-zinc-400 hover:bg-zinc-900 hover:text-zinc-200'
              }`}
            >
              <button
                type="button"
                onClick={() => onSelectSession(session.id)}
                className="flex-1 truncate text-left"
              >
                {session.is_pinned ? '📌 ' : ''}
                {session.title}
              </button>
              <button
                type="button"
                onClick={() => onTogglePin(session)}
                title={session.is_pinned ? '取消置顶' : '置顶'}
                className="opacity-0 group-hover:opacity-100 hover:text-amber-300"
              >
                <Pin className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                onClick={() => onDeleteSession(session.id)}
                title="删除会话"
                className="opacity-0 group-hover:opacity-100 hover:text-rose-400"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          );
        })}
      </div>

      <div className="border-t border-zinc-800 p-2">
        <button
          type="button"
          data-testid="settings-button"
          onClick={onOpenSettings}
          className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-xs text-zinc-300 hover:bg-zinc-900"
        >
          <Settings className="h-4 w-4" />
          <span>设置与引擎状态</span>
        </button>
      </div>
    </aside>
  );
}
