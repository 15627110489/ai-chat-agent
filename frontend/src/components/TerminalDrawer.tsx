import React, { useEffect, useRef, useState } from 'react';
import { CornerDownLeft, Plus, RefreshCw, Terminal as TerminalIcon, Trash2, X } from 'lucide-react';

interface TerminalDrawerProps {
  isOpen: boolean;
  projectId: string | null;
  onClose: () => void;
  embedded?: boolean;
}

interface TermTab {
  id: string;
  label: string;
  output: string;
  cwd: string;
  connected: boolean;
  history: string[];
}

const ANSI_COLORS: Record<string, string> = {
  '30': 'text-zinc-500',
  '31': 'text-rose-400',
  '32': 'text-emerald-400',
  '33': 'text-amber-300',
  '34': 'text-sky-400',
  '35': 'text-fuchsia-400',
  '36': 'text-cyan-300',
  '37': 'text-zinc-100',
  '90': 'text-zinc-500',
  '91': 'text-rose-300',
  '92': 'text-emerald-300',
  '93': 'text-amber-200',
  '94': 'text-sky-300',
  '95': 'text-fuchsia-300',
  '96': 'text-cyan-200',
  '97': 'text-white',
};

function renderAnsiText(text: string): React.ReactNode {
  const parts = text.split(/\x1b\[([0-9;]*)m/g);
  if (parts.length === 1) return text;
  const nodes: React.ReactNode[] = [];
  let cls = 'text-zinc-200';
  for (let i = 0; i < parts.length; i += 2) {
    const chunk = parts[i];
    if (chunk) {
      nodes.push(
        <span key={i} className={cls}>
          {chunk}
        </span>
      );
    }
    const codeStr = parts[i + 1];
    if (codeStr !== undefined) {
      const codes = codeStr.split(';');
      if (codes.includes('0') || codes.includes('')) {
        cls = 'text-zinc-200';
      } else {
        for (const c of codes) {
          if (ANSI_COLORS[c]) cls = ANSI_COLORS[c];
        }
      }
    }
  }
  return nodes;
}

export const TerminalDrawer: React.FC<TerminalDrawerProps> = ({
  isOpen,
  projectId,
  onClose,
  embedded = false,
}) => {
  const [tabs, setTabs] = useState<TermTab[]>([
    { id: 't-1', label: 'Shell 1', output: '', cwd: '', connected: false, history: [] },
  ]);
  const [activeTabId, setActiveTabId] = useState('t-1');
  const [cmd, setCmd] = useState('');
  const [histIdx, setHistIdx] = useState(-1);

  const wsMapRef = useRef<Record<string, WebSocket>>({});
  const scrollRef = useRef<HTMLPreElement>(null);

  const activeTab = tabs.find((t) => t.id === activeTabId) || tabs[0];

  const connectTab = (tabId: string) => {
    const existing = wsMapRef.current[tabId];
    if (existing) {
      try {
        existing.send(JSON.stringify({ type: 'close' }));
      } catch {
        // ignore
      }
      existing.close();
    }

    const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const qs = projectId ? `?project_id=${encodeURIComponent(projectId)}` : '';
    const ws = new WebSocket(`${proto}//${window.location.host}/api/terminal/ws${qs}`);
    wsMapRef.current[tabId] = ws;

    ws.onopen = () =>
      setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, connected: true } : t)));
    ws.onclose = () =>
      setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, connected: false } : t)));
    ws.onerror = () =>
      setTabs((prev) => prev.map((t) => (t.id === tabId ? { ...t, connected: false } : t)));
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'ready') {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId
                ? { ...t, cwd: msg.cwd || '', output: t.output + `\x1b[32m[Connected]\x1b[0m ${msg.cwd || ''}\n` }
                : t
            )
          );
        } else if (msg.type === 'output' && typeof msg.data === 'string') {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === tabId ? { ...t, output: (t.output + msg.data).slice(-60000) } : t
            )
          );
        }
      } catch {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === tabId ? { ...t, output: (t.output + String(evt.data)).slice(-60000) } : t
          )
        );
      }
    };
  };

  useEffect(() => {
    if (!isOpen) return;
    tabs.forEach((t) => {
      if (!wsMapRef.current[t.id] || wsMapRef.current[t.id].readyState > 1) {
        connectTab(t.id);
      }
    });
  }, [isOpen, projectId]);

  useEffect(() => {
    return () => {
      Object.values(wsMapRef.current).forEach((ws) => {
        try {
          if (ws.readyState === WebSocket.OPEN) ws.send(JSON.stringify({ type: 'close' }));
          ws.close();
        } catch {
          // ignore
        }
      });
      wsMapRef.current = {};
    };
  }, []);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [activeTab?.output, activeTabId]);

  if (!isOpen || !activeTab) return null;

  const handleAddTab = () => {
    const id = `t-${Date.now().toString(36)}`;
    const nextNum = tabs.length + 1;
    setTabs((prev) => [
      ...prev,
      { id, label: `Shell ${nextNum}`, output: '', cwd: '', connected: false, history: [] },
    ]);
    setActiveTabId(id);
    setTimeout(() => connectTab(id), 0);
  };

  const handleCloseTab = (tabId: string) => {
    const ws = wsMapRef.current[tabId];
    if (ws) {
      try {
        ws.send(JSON.stringify({ type: 'close' }));
        ws.close();
      } catch {
        // ignore
      }
      delete wsMapRef.current[tabId];
    }
    if (tabs.length <= 1) {
      onClose();
      return;
    }
    const remaining = tabs.filter((t) => t.id !== tabId);
    setTabs(remaining);
    if (activeTabId === tabId) setActiveTabId(remaining[0].id);
  };

  const sendCommand = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = cmd.trim();
    const ws = wsMapRef.current[activeTab.id];
    if (!trimmed || !ws || ws.readyState !== WebSocket.OPEN) return;
    ws.send(JSON.stringify({ type: 'input', data: trimmed }));
    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTab.id ? { ...t, history: [trimmed, ...t.history.slice(0, 49)] } : t
      )
    );
    setHistIdx(-1);
    setCmd('');
  };

  return (
    <div
      className={
        embedded
          ? 'flex-1 h-full min-h-0 w-full bg-[#141518] text-zinc-100 flex flex-col'
          : 'h-[248px] shrink-0 border-t border-[var(--border-strong)] bg-[#141518] text-zinc-100 flex flex-col'
      }
    >
      <div className="h-9 px-2.5 border-b border-zinc-800 flex items-center justify-between text-xs gap-2">
        <div className="flex items-center gap-1 min-w-0 overflow-x-auto">
          {tabs.map((t) => (
            <div
              key={t.id}
              onClick={() => setActiveTabId(t.id)}
              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-md cursor-pointer transition shrink-0 ${
                t.id === activeTab.id
                  ? 'bg-zinc-800 text-zinc-100 font-medium'
                  : 'text-zinc-400 hover:bg-zinc-800/50 hover:text-zinc-200'
              }`}
            >
              <TerminalIcon className="w-3 h-3 text-emerald-400" />
              <span>{t.label}</span>
              <span
                className={`w-1.5 h-1.5 rounded-full ${t.connected ? 'bg-emerald-400' : 'bg-rose-400'}`}
              />
              {tabs.length > 1 && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    handleCloseTab(t.id);
                  }}
                  className="ml-0.5 text-zinc-500 hover:text-zinc-200"
                >
                  <X className="w-3 h-3" />
                </button>
              )}
            </div>
          ))}
          <button
            type="button"
            onClick={handleAddTab}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200 shrink-0"
            title="新建终端标签页"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
          {activeTab.cwd && (
            <span className="ml-2 text-[11px] text-zinc-500 truncate font-mono hidden md:inline">
              {activeTab.cwd}
            </span>
          )}
        </div>
        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() =>
              setTabs((prev) => prev.map((t) => (t.id === activeTab.id ? { ...t, output: '' } : t)))
            }
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            title="清屏"
          >
            <Trash2 className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={() => connectTab(activeTab.id)}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            title="重连当前终端"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={onClose}
            className="p-1 rounded hover:bg-zinc-800 text-zinc-400 hover:text-zinc-200"
            title="关闭终端"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      <pre
        ref={scrollRef}
        className="flex-1 overflow-y-auto px-3 py-2 text-[12px] leading-5 font-mono text-zinc-200 whitespace-pre-wrap break-all select-text"
      >
        {activeTab.output ? renderAnsiText(activeTab.output) : 'Starting workspace shell...'}
      </pre>

      <form
        onSubmit={sendCommand}
        className="h-9 px-3 border-t border-zinc-800 flex items-center gap-2 bg-[#1a1c20]"
      >
        <span className="text-emerald-400 font-mono text-xs select-none">$</span>
        <input
          type="text"
          value={cmd}
          onChange={(e) => setCmd(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'ArrowUp' && activeTab.history.length > 0) {
              e.preventDefault();
              const next = Math.min(histIdx + 1, activeTab.history.length - 1);
              setHistIdx(next);
              setCmd(activeTab.history[next]);
            } else if (e.key === 'ArrowDown') {
              e.preventDefault();
              if (histIdx <= 0) {
                setHistIdx(-1);
                setCmd('');
              } else {
                const next = histIdx - 1;
                setHistIdx(next);
                setCmd(activeTab.history[next]);
              }
            }
          }}
          placeholder="输入命令后按 Enter 执行（支持多标签 & ANSI 彩色输出）..."
          className="flex-1 bg-transparent text-xs font-mono text-zinc-100 placeholder-zinc-500 focus:outline-none"
        />
        <button
          type="submit"
          disabled={!activeTab.connected || !cmd.trim()}
          className="p-1 rounded text-zinc-400 hover:text-zinc-100 disabled:opacity-30"
          title="执行"
        >
          <CornerDownLeft className="w-3.5 h-3.5" />
        </button>
      </form>
    </div>
  );
};
