import { useCallback, useEffect, useState } from 'react';
import { apiClient } from './core/api/client';
import { AppHeader } from './core/components/AppHeader';
import { ChatComposer } from './core/components/ChatComposer';
import { MessageList } from './core/components/MessageList';
import { StatusNoticeBanner } from './core/components/StatusNoticeBanner';
import { buildMentionPromptPrefix } from './core/hooks/mentionPrompt';
import { useChatWorkspace } from './core/hooks/useChatWorkspace';
import { getActiveBranchPath } from './core/store/messageTree';
import { applyTheme, getInitialTheme, toggleTheme, type ThemeMode } from './core/styles/theme';
import { CanvasRightRail, useCanvasStore } from './features/canvas';
import {
  effortToDefaultTier,
  ReasoningEffortPopover,
  registerComposerSlots,
  SandboxTierMenu,
  TempChatBanner,
  TempChatToggle,
  tierToReasoningEffort,
  useComposerStore,
} from './features/composer';
import { captureDesktopScreenshotFile, DesktopTitleBar, useNavHistoryStore } from './features/desktop-chrome';
import { PluginsHubView, registerMcpSlots, useMcpStore } from './features/mcp';
import { registerMemorySlots } from './features/memory';
import { MentionChips, MentionMenu, stripTrailingMention, useMentionCandidates, useMentionsStore } from './features/mentions';
import { ProjectEmptyState, projectsApi, ProjectsModal, registerProjectsSlots, useProjectsStore } from './features/projects';
import { SettingsPage } from './features/settings';
import { ShareSnapshotModal, ShareTriggerButton } from './features/share';
import { DesktopSidebar, SidebarMoreMenu, useSidebarStore } from './features/sidebar';
import {
  PlusActionMenu,
  ScrollToBottomButton,
  SlashToolMenu,
  SlashToolTags,
  SlashTriggerButton,
  useSlashComposer,
  type SlashActionId,
} from './features/slash-tools';
import { SplitWorkbenchRail, useWorkbenchStore } from './features/workbench';

registerComposerSlots();
registerProjectsSlots();
registerMemorySlots();
registerMcpSlots();

export function App() {
  const { mode: sidebarMode, collapsed: sidebarCollapsed, toggleCollapsed: toggleSidebar, setCollapsed: setSidebarCollapsed } = useSidebarStore();
  const { open: canvasOpen, openArtifact } = useCanvasStore();
  const { open: workbenchOpen, toggleOpen: toggleWorkbenchOpen, openTab: openWorkbenchTab } = useWorkbenchStore();
  const { reasoningTier, setReasoningTier, selectedModel, loadModels } = useComposerStore();
  const { projects, activeProjectId, loadProjects, setModalOpen: setProjectsModalOpen, setActiveProjectId } = useProjectsStore();
  const { servers: mcpServers, loadServers: loadMcpServers } = useMcpStore();
  const { mentions, addMention, removeMention, clearMentions } = useMentionsStore();
  const pushHistory = useNavHistoryStore((s) => s.push);
  const slash = useSlashComposer();

  const [activeView, setActiveView] = useState<'workspace' | 'settings' | 'plugins'>('workspace');
  const [shareOpen, setShareOpen] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemeMode>(() => getInitialTheme());

  const ws = useChatWorkspace({
    onInit: () => { void loadProjects(); void loadModels(); void loadMcpServers(); },
    onSessionLoaded: ({ projectId, reasoningEffort }) => { setReasoningTier(effortToDefaultTier(reasoningEffort)); setActiveProjectId(projectId); },
    onCanvasPatch: (artifact) => { openArtifact(artifact); openWorkbenchTab('editor'); },
    getTurnOptions: () => ({
      sandboxMode: ws.sandboxMode,
      reasoningEffort: tierToReasoningEffort(reasoningTier),
      model: selectedModel,
      temporaryChat: useComposerStore.getState().temporaryChat,
      activeSkills: [...slash.selectedTools],
      studyMode: false,
      canvasMode: false,
      thinkLonger: slash.selectedTools.includes('plan') || slash.selectedTools.includes('deep_research') || reasoningTier === 'extra_high' || reasoningTier === 'pro',
      clearSkills: slash.clearTools,
    }),
  });

  useEffect(() => { applyTheme(theme); }, [theme]);
  useEffect(() => { if (ws.currentSessionId) pushHistory(ws.currentSessionId); }, [pushHistory, ws.currentSessionId]);
  useEffect(() => {
    const handleResize = () => {
      if ((canvasOpen || workbenchOpen) && window.innerWidth < 1040) setSidebarCollapsed(true);
    };
    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [canvasOpen, workbenchOpen, setSidebarCollapsed]);

  const searchProjectFiles = useCallback(async (projectId: string, query: string) => {
    const res = await projectsApi.searchFiles(projectId, query, 20);
    return res.entries.map((e) => ({ name: e.name, path: e.path }));
  }, []);

  const { mentionQuery, mentionCandidates } = useMentionCandidates({
    draftText: slash.draftText,
    projectId: activeProjectId,
    sessions: ws.sessions,
    searchProjectFiles,
  });

  const handleSendWithMentions = async (rawText: string) => {
    const prefix = await buildMentionPromptPrefix(mentions, activeProjectId, (id, rel) => projectsApi.readFileSnippet(id, rel));
    clearMentions();
    await ws.runTurn({ content: prefix ? `${prefix}\n\n${rawText}` : rawText });
  };

  const handleSlashAction = (actionId: SlashActionId) => {
    slash.setDraftText('');
    if (actionId === 'mcp') setActiveView('settings');
    else if (actionId === 'new_chat' || actionId === 'branch') void ws.createSession(activeProjectId ?? undefined);
    else if (actionId === 'sandbox') ws.setSandboxMode(ws.sandboxMode === 'read_only' ? 'workspace_write' : 'read_only');
    else if (actionId === 'reasoning') useComposerStore.getState().stepTier(1);
    else if (actionId === 'status') setStatusNotice(`引擎: ${ws.engineMode} | 沙盒: ${ws.sandboxMode} | 模型: ${selectedModel ?? '默认'}`);
  };

  const handleCaptureScreenshot =
    typeof window !== 'undefined' && window.desktopApi
      ? async () => {
          const file = await captureDesktopScreenshotFile();
          if (file) await ws.uploadFile(file);
        }
      : undefined;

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
      topBanner={<><TempChatBanner /><StatusNoticeBanner message={statusNotice} onClose={() => setStatusNotice(null)} /></>}
      inlineTags={<><MentionChips mentions={mentions} onRemove={removeMention} /><SlashToolTags selectedTools={slash.selectedTools} onRemove={slash.removeTool} /></>}
      popover={
        mentionQuery !== null && mentionCandidates.length > 0 ? (
          <MentionMenu items={mentionCandidates} onSelect={(item) => { addMention(item); slash.setDraftText(stripTrailingMention(slash.draftText)); }} />
        ) : slash.isMenuVisible ? (
          <SlashToolMenu tools={slash.filteredTools} actions={slash.filteredActions} highlightedIndex={slash.highlightedIndex} onHighlight={slash.setHighlightedIndex} onSelect={slash.selectTool} onSelectAction={handleSlashAction} />
        ) : null
      }
      plusButtonSlot={<PlusActionMenu mcpServers={mcpServers} onUploadFile={(file) => void ws.uploadFile(file)} onCaptureScreenshot={handleCaptureScreenshot} onSelectSkill={(id) => slash.selectTool(id)} />}
      sandboxSlot={<SandboxTierMenu mode={ws.sandboxMode} onChange={ws.setSandboxMode} />}
      slashTrigger={<SlashTriggerButton active={slash.isMenuVisible} onClick={slash.toggleManualOpen} />}
      reasoningSlot={<ReasoningEffortPopover />}
      onChangeSandbox={ws.setSandboxMode}
      onUploadFile={(file) => void ws.uploadFile(file)}
      onRemoveAttachment={ws.removeAttachment}
      onSend={(text) => void handleSendWithMentions(text)}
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
        onToggleWorkbench={toggleWorkbenchOpen}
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
          extraNav={<SidebarMoreMenu onOpenPlugins={() => setActiveView('plugins')} onStartCanvas={() => { setActiveView('workspace'); openWorkbenchTab('editor'); }} onStartDeepPlan={() => { setActiveView('workspace'); setReasoningTier('pro'); slash.selectTool('plan'); }} />}
          onNewSession={() => { setActiveView('workspace'); void ws.createSession(); }}
          onNewProjectSession={(projectId) => { setActiveView('workspace'); void ws.createSession(projectId); }}
          onOpenProjectsModal={() => setProjectsModalOpen(true)}
          onSelectSession={(id) => { setActiveView('workspace'); void ws.loadSession(id); }}
          onTogglePin={(session) => void apiClient.updateSession(session.id, { is_pinned: !session.is_pinned }).then(() => ws.refreshSessions())}
          onRenameSession={(id, title) => void apiClient.updateSession(id, { title }).then(() => ws.refreshSessions())}
          onDeleteSession={(id) => void ws.deleteSession(id)}
          onToggleTheme={() => setTheme((prev) => toggleTheme(prev))}
          onOpenSettings={() => setActiveView('settings')}
        />
        {activeView === 'plugins' ? (
          <PluginsHubView onOpenSettingsMcp={() => setActiveView('settings')} />
        ) : (
          <main className="flex min-w-0 flex-1 flex-col bg-[var(--bg-canvas)]">
            <AppHeader
              title={activeTitle}
              sidebarCollapsed={sidebarCollapsed}
              rightActions={<><TempChatToggle />{!isEmpty && ws.currentSessionId ? <ShareTriggerButton onClick={() => setShareOpen(true)} /> : null}</>}
              onExpandSidebar={toggleSidebar}
              onNewSession={() => void ws.createSession()}
              onToggleWorkbench={toggleWorkbenchOpen}
            />
            {isEmpty ? (
              <div className="flex min-h-0 flex-1 flex-col items-center justify-center pb-12">
                <ProjectEmptyState
                  activeProject={projects.find((p) => p.id === activeProjectId) ?? null}
                  projects={projects}
                  recentSessions={ws.sessions}
                  onSelectSession={(id) => void ws.loadSession(id)}
                  onSelectProject={(id) => {
                    setActiveProjectId(id);
                    if (ws.currentSessionId) void apiClient.updateSession(ws.currentSessionId, { project_id: id }).then(() => ws.refreshSessions());
                  }}
                  onOpenCreateProject={() => setProjectsModalOpen(true)}
                />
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
                  onEditResend={(parentId, text) => void ws.runTurn({ content: text, parentMessageId: parentId, branchMode: true })}
                  onRegenerate={(userMessageId) => void ws.runTurn({ parentMessageId: userMessageId, branchMode: true })}
                  onOpenCanvas={(artifact) => { openArtifact(artifact); openWorkbenchTab('editor'); }}
                />
                {composerElement}
              </>
            )}
          </main>
        )}
        <SplitWorkbenchRail projectId={activeProjectId} sandboxMode={ws.sandboxMode} renderEditor={() => <CanvasRightRail />} />
      </div>
      <ProjectsModal onNewProjectSession={(projectId) => void ws.createSession(projectId)} />
      <ShareSnapshotModal open={shareOpen} sessionId={ws.currentSessionId} title={activeTitle} messages={branchMessages} onClose={() => setShareOpen(false)} />
    </div>
  );
}
