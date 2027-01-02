import type { Attachment, ReasoningEffort, SandboxMode, SessionSummary } from '@app/contracts';
import { Moon, PanelRight, Sun } from 'lucide-react';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from './core/api/client';
import { streamChat } from './core/api/sseClient';
import { ChatComposer } from './core/components/ChatComposer';
import type { CanvasArtifact } from './core/components/MessageBubble';
import { MessageList } from './core/components/MessageList';
import { SettingsModal } from './core/components/SettingsModal';
import { Sidebar } from './core/components/Sidebar';
import { WorkbenchShell } from './core/components/WorkbenchShell';
import { findLatestDescendant } from './core/store/messageTree';
import { useChatCoreStore } from './core/store/useChatCoreStore';
import { applyTheme, getInitialTheme, toggleTheme, type ThemeMode } from './core/styles/theme';

export function App() {
  const {
    currentSessionId,
    messages,
    activeLeafId,
    streaming,
    setSessionSnapshot,
    setActiveLeafId,
    appendLocalUserMessage,
    startStreaming,
    applyStreamEvent,
    finishStreaming,
  } = useChatCoreStore();

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [engineMode, setEngineMode] = useState('codex');
  const [sandboxMode, setSandboxMode] = useState<SandboxMode>('read_only');
  const [reasoningEffort, setReasoningEffort] = useState<ReasoningEffort>('low');
  const [studyMode, setStudyMode] = useState(false);
  const [canvasMode, setCanvasMode] = useState(false);
  const [thinkLonger, setThinkLonger] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [workbenchOpen, setWorkbenchOpen] = useState(false);
  const [activeArtifact, setActiveArtifact] = useState<CanvasArtifact | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  const refreshSessions = useCallback(async () => {
    const list = await apiClient.listSessions();
    setSessions(list);
    return list;
  }, []);

  const loadSession = useCallback(
    async (sessionId: string) => {
      const detail = await apiClient.getSession(sessionId);
      setSessionSnapshot(detail.id, detail.messages, detail.active_leaf_id);
      setSandboxMode(detail.sandbox_mode);
      setReasoningEffort(detail.reasoning_effort);
    },
    [setSessionSnapshot],
  );

  useEffect(() => {
    void (async () => {
      const health = await apiClient.health();
      setEngineMode(health.mode);
      const list = await refreshSessions();
      if (list[0]) {
        await loadSession(list[0].id);
      }
    })();
  }, [loadSession, refreshSessions]);

  const handleNewSession = async () => {
    const created = await apiClient.createSession();
    await refreshSessions();
    await loadSession(created.id);
  };

  const runTurn = async (options: {
    content?: string;
    parentMessageId?: string | null;
    branchMode?: boolean;
  }) => {
    let targetSessionId = currentSessionId;
    if (!targetSessionId) {
      const created = await apiClient.createSession();
      targetSessionId = created.id;
      await refreshSessions();
      setSessionSnapshot(created.id, [], null);
    }

    const attachmentIds = options.branchMode ? [] : attachments.map((a) => a.id);
    if (!options.branchMode && options.content) {
      appendLocalUserMessage({
        id: `temp_${Date.now()}`,
        session_id: targetSessionId,
        parent_id: options.parentMessageId ?? activeLeafId,
        role: 'user',
        parts: [{ type: 'text', text: options.content }],
        created_at: new Date().toISOString(),
      });
    }

    const controller = new AbortController();
    abortRef.current = controller;
    startStreaming();
    setAttachments([]);

    let errorMessage: string | null = null;
    try {
      await streamChat(
        targetSessionId,
        {
          content: options.content ?? null,
          parent_message_id: options.parentMessageId,
          branch_mode: Boolean(options.branchMode),
          attachment_ids: attachmentIds,
          sandbox_mode: sandboxMode,
          reasoning_effort: reasoningEffort,
          active_skills: [],
          study_mode: studyMode,
          canvas_mode: canvasMode,
          think_longer: thinkLonger,
        },
        {
          signal: controller.signal,
          onEvent: (event) => {
            applyStreamEvent(event);
            if (event.type === 'canvas_patch') {
              setActiveArtifact({
                artifactId: event.artifact_id,
                title: event.title,
                language: event.language,
                operation: event.operation,
                content: event.content,
              });
              setWorkbenchOpen(true);
            }
            if (event.type === 'error') {
              errorMessage = `${event.code}: ${event.message}`;
            }
          },
        },
      );
    } catch (error) {
      if (!controller.signal.aborted) {
        errorMessage = error instanceof Error ? error.message : '流式对话失败';
      }
    } finally {
      abortRef.current = null;
      await loadSession(targetSessionId);
      finishStreaming(errorMessage);
      await refreshSessions();
    }
  };

  const handleStop = async () => {
    abortRef.current?.abort();
    if (currentSessionId) {
      await apiClient.abortSession(currentSessionId);
    }
  };

  const handleSelectBranch = async (nodeId: string) => {
    if (!currentSessionId || streaming.isStreaming) {
      return;
    }
    const targetLeaf = findLatestDescendant(messages, nodeId);
    setActiveLeafId(targetLeaf);
    await apiClient.updateSession(currentSessionId, { active_leaf_id: targetLeaf });
  };

  const handleUploadFile = async (file: File) => {
    const saved = await apiClient.uploadAttachment(file, currentSessionId);
    setAttachments((prev) => [...prev, saved]);
  };

  return (
    <div className="flex h-full w-full overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <Sidebar
        sessions={sessions}
        currentSessionId={currentSessionId}
        engineMode={engineMode}
        onNewSession={() => void handleNewSession()}
        onSelectSession={(id) => void loadSession(id)}
        onTogglePin={(session) =>
          void apiClient.updateSession(session.id, { is_pinned: !session.is_pinned }).then(() => refreshSessions())
        }
        onDeleteSession={(id) =>
          void apiClient.deleteSession(id).then(async () => {
            const list = await refreshSessions();
            if (currentSessionId === id) {
              if (list[0]) {
                await loadSession(list[0].id);
              } else {
                setSessionSnapshot(null, [], null);
              }
            }
          })
        }
        onOpenSettings={() => setSettingsOpen(true)}
      />

      <main className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-[var(--border-subtle)] px-4 py-2.5 text-xs">
          <div className="truncate font-medium text-[var(--text-primary)]">
            {sessions.find((s) => s.id === currentSessionId)?.title ?? '新对话'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              data-testid="theme-toggle-btn"
              onClick={() => setTheme((prev) => toggleTheme(prev))}
              title={theme === 'dark' ? '切换浅色主题' : '切换深色主题'}
              className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              {theme === 'dark' ? <Sun className="h-3.5 w-3.5" /> : <Moon className="h-3.5 w-3.5" />}
            </button>
            <button
              type="button"
              onClick={() => setWorkbenchOpen((prev) => !prev)}
              className="flex items-center gap-1 rounded-[var(--radius-xs)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-2 py-1 text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
            >
              <PanelRight className="h-3.5 w-3.5" />
              <span>工作台</span>
            </button>
          </div>
        </header>

        <MessageList
          messages={messages}
          activeLeafId={activeLeafId}
          isStreaming={streaming.isStreaming}
          streamingParts={streaming.parts}
          statusMessage={streaming.statusMessage}
          streamError={streaming.error}
          onSelectBranch={(id) => void handleSelectBranch(id)}
          onEditResend={(parentId, text) =>
            void runTurn({ content: text, parentMessageId: parentId, branchMode: true })
          }
          onRegenerate={(userMessageId) =>
            void runTurn({ parentMessageId: userMessageId, branchMode: true })
          }
          onOpenCanvas={(artifact) => {
            setActiveArtifact(artifact);
            setWorkbenchOpen(true);
          }}
        />

        <ChatComposer
          isStreaming={streaming.isStreaming}
          sandboxMode={sandboxMode}
          reasoningEffort={reasoningEffort}
          studyMode={studyMode}
          canvasMode={canvasMode}
          thinkLonger={thinkLonger}
          attachments={attachments}
          onChangeSandbox={setSandboxMode}
          onChangeReasoning={setReasoningEffort}
          onToggleMode={(mode) => {
            if (mode === 'study') setStudyMode((v) => !v);
            if (mode === 'canvas') setCanvasMode((v) => !v);
            if (mode === 'think') setThinkLonger((v) => !v);
          }}
          onUploadFile={(file) => void handleUploadFile(file)}
          onRemoveAttachment={(id) => setAttachments((prev) => prev.filter((a) => a.id !== id))}
          onSend={(text) => void runTurn({ content: text })}
          onStop={() => void handleStop()}
        />
      </main>

      <WorkbenchShell
        open={workbenchOpen}
        artifact={activeArtifact}
        onClose={() => setWorkbenchOpen(false)}
      />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </div>
  );
}
