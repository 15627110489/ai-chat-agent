import { useEffect, useState } from 'react';
import { apiClient } from './core/api/client';
import { AppHeader } from './core/components/AppHeader';
import { ChatComposer } from './core/components/ChatComposer';
import { MessageList } from './core/components/MessageList';
import { useChatWorkspace } from './core/hooks/useChatWorkspace';
import { getActiveBranchPath } from './core/store/messageTree';
import { applyTheme, getInitialTheme, toggleTheme, type ThemeMode } from './core/styles/theme';
import { CanvasRightRail, useCanvasStore } from './features/canvas';
import {
  effortToDefaultTier,
  ReasoningEffortPopover,
  registerComposerSlots,
  TempChatBanner,
  TempChatToggle,
  tierToReasoningEffort,
  useComposerStore,
} from './features/composer';
import { DesktopTitleBar, useNavHistoryStore } from './features/desktop-chrome';
import { registerMcpSlots } from './features/mcp';
import { registerMemorySlots } from './features/memory';
import { ProjectsModal, registerProjectsSlots, useProjectsStore } from './features/projects';
import { SettingsPage } from './features/settings';
import { DesktopSidebar, useSidebarStore } from './features/sidebar';
import {
  ScrollToBottomButton,
  SlashToolMenu,
  SlashToolTags,
  SlashTriggerButton,
  useSlashComposer,
} from './features/slash-tools';

registerComposerSlots();
registerProjectsSlots();
registerMemorySlots();
registerMcpSlots();

export function App() {
  const sidebarMode = useSidebarStore((s) => s.mode);
  const sidebarCollapsed = useSidebarStore((s) => s.collapsed);
  const toggleSidebar = useSidebarStore((s) => s.toggleCollapsed);
  const setSidebarCollapsed = useSidebarStore((s) => s.setCollapsed);
  const canvasOpen = useCanvasStore((s) => s.open);
  const openArtifact = useCanvasStore((s) => s.openArtifact);
  const toggleCanvasOpen = useCanvasStore((s) => s.toggleOpen);
  const reasoningTier = useComposerStore((s) => s.reasoningTier);
  const setReasoningTier = useComposerStore((s) => s.setReasoningTier);
  const selectedModel = useComposerStore((s) => s.selectedModel);
  const loadModels = useComposerStore((s) => s.loadModels);
  const projects = useProjectsStore((s) => s.projects);
  const loadProjects = useProjectsStore((s) => s.loadProjects);
  const setProjectsModalOpen = useProjectsStore((s) => s.setModalOpen);
  const setActiveProjectId = useProjectsStore((s) => s.setActiveProjectId);
  const pushHistory = useNavHistoryStore((s) => s.push);
  const slash = useSlashComposer();

  const [activeView, setActiveView] = useState<'workspace' | 'settings'>('workspace');
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  const ws = useChatWorkspace({
    onInit: () => {
      void loadProjects();
      void loadModels();
    },
    onSessionLoaded: ({ projectId, reasoningEffort }) => {
      setReasoningTier(effortToDefaultTier(reasoningEffort));
      setActiveProjectId(projectId);
    },
    onCanvasPatch: (artifact) => openArtifact(artifact),
    getTurnOptions: () => ({
      sandboxMode: ws.sandboxMode,
      reasoningEffort: tierToReasoningEffort(reasoningTier),
      model: selectedModel,
      temporaryChat: useComposerStore.getState().temporaryChat,
      activeSkills: [...slash.selectedTools],
      studyMode: false,
      canvasMode: false,
      thinkLonger:
        slash.selectedTools.includes('plan') ||
        slash.selectedTools.includes('deep_research') ||
        reasoningTier === 'extra_high' ||
        reasoningTier === 'pro',
      clearSkills: slash.clearTools,
    }),
  });

  useEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => {
    if (ws.currentSessionId) {
      pushHistory(ws.currentSessionId);
    }
  }, [pushHistory, ws.currentSessionId]);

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

  const branchMessages = getActiveBranchPath(ws.messages, ws.activeLeafId);
  const isEmpty = branchMessages.length === 0 && !ws.streaming.isStreaming;
  const activeTitle = ws.sessions.find((s) => s.id === ws.currentSessionId)?.title ?? '新聊天';

  const composerElement = (
    <ChatComposer
      isStreaming={ws.streaming.isStreaming}
      sandboxMode={ws.sandboxMode}
      showSandboxControl={sidebarMode === 'codex'}
      attachments={ws.attachments}
      value={slash.draftText}
      onValueChange={slash.setDraftText}
      onBeforeKeyDown={slash.handleBeforeKeyDown}
      centered={isEmpty}
      topBanner={<TempChatBanner />}
      inlineTags={<SlashToolTags selectedTools={slash.selectedTools} onRemove={slash.removeTool} />}
      popover={
        slash.isMenuVisible ? (
          <SlashToolMenu
            tools={slash.filteredTools}
            highlightedIndex={slash.highlightedIndex}
            onHighlight={slash.setHighlightedIndex}
            onSelect={slash.selectTool}
          />
        ) : null
      }
      slashTrigger={<SlashTriggerButton active={slash.isMenuVisible} onClick={slash.toggleManualOpen} />}
      reasoningSlot={<ReasoningEffortPopover />}
      onChangeSandbox={ws.setSandboxMode}
      onUploadFile={(file) => void ws.uploadFile(file)}
      onRemoveAttachment={ws.removeAttachment}
      onSend={(text) => void ws.runTurn({ content: text })}
      onStop={() => void ws.stopTurn()}
    />
  );

  if (activeView === 'settings') {
    return (
      <SettingsPage
        theme={theme}
        onToggleTheme={() => setTheme((prev) => toggleTheme(prev))}
        onBack={() => setActiveView('workspace')}
        onModelsChanged={() => void loadModels()}
      />
    );
  }

  return (
    <div className="flex h-full w-full flex-col overflow-hidden bg-[var(--bg-canvas)] text-[var(--text-primary)]">
      <DesktopTitleBar
        onNewSession={() => void ws.createSession()}
        onOpenDirectoryProject={() => setProjectsModalOpen(true)}
        onOpenSettings={() => setActiveView('settings')}
        onToggleSidebar={toggleSidebar}
        onToggleWorkbench={toggleCanvasOpen}
        onToggleTheme={() => setTheme((prev) => toggleTheme(prev))}
        onNavigateSession={(id) => void ws.loadSession(id)}
      />
      <div className="flex min-h-0 flex-1 overflow-hidden">
      <DesktopSidebar
        sessions={ws.sessions}
        currentSessionId={ws.currentSessionId}
        engineMode={ws.engineMode}
        isStreaming={ws.streaming.isStreaming}
        theme={theme}
        projects={projects}
        onNewSession={() => void ws.createSession()}
        onNewProjectSession={(projectId) => void ws.createSession(projectId)}
        onOpenProjectsModal={() => setProjectsModalOpen(true)}
        onSelectSession={(id) => void ws.loadSession(id)}
        onTogglePin={(session) =>
          void apiClient.updateSession(session.id, { is_pinned: !session.is_pinned }).then(() => ws.refreshSessions())
        }
        onRenameSession={(id, title) =>
          void apiClient.updateSession(id, { title }).then(() => ws.refreshSessions())
        }
        onDeleteSession={(id) => void ws.deleteSession(id)}
        onToggleTheme={() => setTheme((prev) => toggleTheme(prev))}
        onOpenSettings={() => setActiveView('settings')}
      />

      <main className="flex min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]">
        <AppHeader
          title={activeTitle}
          sidebarCollapsed={sidebarCollapsed}
          rightActions={<TempChatToggle />}
          onExpandSidebar={toggleSidebar}
          onNewSession={() => void ws.createSession()}
          onToggleWorkbench={toggleCanvasOpen}
        />

        {isEmpty ? (
          <div className="flex min-h-0 flex-1 flex-col items-center justify-center pb-12">
            <h1 className="mb-6 text-[25px] font-semibold tracking-[-0.015em] text-[var(--text-primary)]">
              有什么可以帮你的？
            </h1>
            {composerElement}
          </div>
        ) : (
          <>
            <MessageList
              messages={ws.messages}
              activeLeafId={ws.activeLeafId}
              isStreaming={ws.streaming.isStreaming}
              streamingParts={ws.streaming.parts}
              statusMessage={ws.streaming.statusMessage}
              streamError={ws.streaming.error}
              renderScrollToBottom={(onClick) => <ScrollToBottomButton onClick={onClick} />}
              onSelectBranch={(id) => void ws.selectBranch(id)}
              onEditResend={(parentId, text) =>
                void ws.runTurn({ content: text, parentMessageId: parentId, branchMode: true })
              }
              onRegenerate={(userMessageId) =>
                void ws.runTurn({ parentMessageId: userMessageId, branchMode: true })
              }
              onOpenCanvas={(artifact) => openArtifact(artifact)}
            />
            {composerElement}
          </>
        )}
      </main>

      <CanvasRightRail />
      </div>
      <ProjectsModal onNewProjectSession={(projectId) => void ws.createSession(projectId)} />
    </div>
  );
}
