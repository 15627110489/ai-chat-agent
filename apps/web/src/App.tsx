import type { Attachment, SandboxMode, SessionSummary } from '@app/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from './core/api/client';
import { streamChat } from './core/api/sseClient';
import { AppHeader } from './core/components/AppHeader';
import { ChatComposer } from './core/components/ChatComposer';
import { MessageList } from './core/components/MessageList';
import { SettingsModal } from './core/components/SettingsModal';
import { findLatestDescendant } from './core/store/messageTree';
import { useChatCoreStore } from './core/store/useChatCoreStore';
import { applyTheme, getInitialTheme, toggleTheme, type ThemeMode } from './core/styles/theme';
import { CanvasRightRail, useCanvasStore } from './features/canvas';
import {
  effortToDefaultTier,
  registerComposerSlots,
  TempChatBanner,
  tierToReasoningEffort,
  useComposerStore,
} from './features/composer';
import { registerMcpSlots } from './features/mcp';
import { registerMemorySlots } from './features/memory';
import { ProjectsModal, registerProjectsSlots, useProjectsStore } from './features/projects';
import { DesktopSidebar, useSidebarStore } from './features/sidebar';
import { ScrollToBottomButton, SlashToolMenu, SlashToolTags, SlashTriggerButton, useSlashComposer } from './features/slash-tools';

registerComposerSlots();
registerProjectsSlots();
registerMemorySlots();
registerMcpSlots();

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

  const sidebarCollapsed = useSidebarStore((s) => s.collapsed);
  const toggleSidebar = useSidebarStore((s) => s.toggleCollapsed);
  const setSidebarCollapsed = useSidebarStore((s) => s.setCollapsed);
  const canvasOpen = useCanvasStore((s) => s.open);
  const openArtifact = useCanvasStore((s) => s.openArtifact);
  const toggleCanvasOpen = useCanvasStore((s) => s.toggleOpen);
  const reasoningTier = useComposerStore((s) => s.reasoningTier);
  const setReasoningTier = useComposerStore((s) => s.setReasoningTier);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const setProjectsModalOpen = useProjectsStore((s) => s.setModalOpen);
  const setActiveProjectId = useProjectsStore((s) => s.setActiveProjectId);
  const slash = useSlashComposer();

  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [engineMode, setEngineMode] = useState('codex');
  const [sandboxMode, setSandboxMode] = useState<SandboxMode>('read_only');
  const [studyMode, setStudyMode] = useState(false);
  const [canvasMode, setCanvasMode] = useState(false);
  const [thinkLonger, setThinkLonger] = useState(false);
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());
  const abortRef = useRef<AbortController | null>(null);

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    const handleResize = () => {
      if (canvasOpen && window.innerWidth < 1040) {
        setSidebarCollapsed(true);
      }
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [canvasOpen, setSidebarCollapsed]);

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
      setReasoningTier(effortToDefaultTier(detail.reasoning_effort));
      setActiveProjectId(detail.project_id);
    },
    [setActiveProjectId, setReasoningTier, setSessionSnapshot],
  );

  useEffect(() => {
    void (async () => {
      const health = await apiClient.health();
      setEngineMode(health.mode);
      void loadProjects();
      const list = await refreshSessions();
      if (list[0]) {
        await loadSession(list[0].id);
      }
    })();
  }, [loadProjects, loadSession, refreshSessions]);

  const handleNewSession = async (projectId?: string) => {
    const created = await apiClient.createSession(projectId ? { project_id: projectId } : undefined);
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
    const activeSkills = [...slash.selectedTools];
    slash.clearTools();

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
          reasoning_effort: tierToReasoningEffort(reasoningTier),
          active_skills: activeSkills,
          study_mode: studyMode,
          canvas_mode: canvasMode,
          think_longer: thinkLonger || reasoningTier === 'extra_high' || reasoningTier === 'pro',
        },
        {
          signal: controller.signal,
          temporaryChat: useComposerStore.getState().temporaryChat,
          onEvent: (event) => {
            applyStreamEvent(event);
            if (event.type === 'canvas_patch') {
              openArtifact({
                artifactId: event.artifact_id,
                title: event.title,
                language: event.language,
                operation: event.operation,
                content: event.content,
              });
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
      <DesktopSidebar
        sessions={sessions}
        currentSessionId={currentSessionId}
        engineMode={engineMode}
        isStreaming={streaming.isStreaming}
        projects={projects}
        onNewSession={() => void handleNewSession()}
        onNewProjectSession={(projectId) => void handleNewSession(projectId)}
        onOpenProjectsModal={() => setProjectsModalOpen(true)}
        onSelectSession={(id) => void loadSession(id)}
        onTogglePin={(session) =>
          void apiClient.updateSession(session.id, { is_pinned: !session.is_pinned }).then(() => refreshSessions())
        }
        onRenameSession={(id, title) =>
          void apiClient.updateSession(id, { title }).then(() => refreshSessions())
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
        <AppHeader
          title={sessions.find((s) => s.id === currentSessionId)?.title ?? '新对话'}
          sidebarCollapsed={sidebarCollapsed}
          theme={theme}
          onExpandSidebar={toggleSidebar}
          onNewSession={() => void handleNewSession()}
          onToggleTheme={() => setTheme((prev) => toggleTheme(prev))}
          onToggleWorkbench={toggleCanvasOpen}
        />

        <MessageList
          messages={messages}
          activeLeafId={activeLeafId}
          isStreaming={streaming.isStreaming}
          streamingParts={streaming.parts}
          statusMessage={streaming.statusMessage}
          streamError={streaming.error}
          renderScrollToBottom={(onClick) => <ScrollToBottomButton onClick={onClick} />}
          onSelectBranch={(id) => void handleSelectBranch(id)}
          onEditResend={(parentId, text) =>
            void runTurn({ content: text, parentMessageId: parentId, branchMode: true })
          }
          onRegenerate={(userMessageId) =>
            void runTurn({ parentMessageId: userMessageId, branchMode: true })
          }
          onOpenCanvas={(artifact) => openArtifact(artifact)}
        />

        <ChatComposer
          isStreaming={streaming.isStreaming}
          sandboxMode={sandboxMode}
          studyMode={studyMode}
          canvasMode={canvasMode}
          thinkLonger={thinkLonger}
          attachments={attachments}
          value={slash.draftText}
          onValueChange={slash.setDraftText}
          onBeforeKeyDown={slash.handleBeforeKeyDown}
          topBanner={<TempChatBanner />}
          inlineTags={<SlashToolTags selectedTools={slash.selectedTools} onRemove={slash.removeTool} />}
          popover={slash.isMenuVisible ? <SlashToolMenu tools={slash.filteredTools} highlightedIndex={slash.highlightedIndex} onHighlight={slash.setHighlightedIndex} onSelect={slash.selectTool} /> : null}
          slashTrigger={<SlashTriggerButton active={slash.isMenuVisible} onClick={slash.toggleManualOpen} />}
          onChangeSandbox={setSandboxMode}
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

      <CanvasRightRail />

      <SettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <ProjectsModal onNewProjectSession={(projectId) => void handleNewSession(projectId)} />
    </div>
  );
}
