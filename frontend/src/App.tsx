import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api/client';
import { useProjectGit } from './store/useProjectGit';
import { useAppStore } from './store/useAppStore';
import type {
  Attachment,
  ChatRequestPayload,
  Message,
  Preset,
  Provider,
  SessionDetail,
  SessionSummary,
} from './types';
import { Sidebar } from './components/Sidebar';
import { ChatView } from './components/ChatView';
import { ProjectWorkspace } from './components/ProjectWorkspace';
import { RightRail } from './components/RightRail';
import { ChatSummaryCard } from './components/ChatSummaryCard';
import { AutomationsModal } from './components/AutomationsModal';
import { TerminalDrawer } from './components/TerminalDrawer';
import { CommandPalette } from './components/CommandPalette';
import { LibraryView } from './components/LibraryView';
import { ProviderModal } from './components/ProviderModal';
import { PresetModal } from './components/PresetModal';
import { ProjectModal } from './components/ProjectModal';
import { MemoryModal } from './components/MemoryModal';
import { PluginModal } from './components/PluginModal';
import { SettingsModal } from './components/SettingsModal';
import type { BranchInfo } from './components/MessageItem';

function computeBranchView(
  messages: Message[],
  activeLeafId?: string | null
): { visible: Message[]; branchMap: Record<string, BranchInfo> } {
  if (!messages.length) return { visible: [], branchMap: {} };
  const hasParentLinks = messages.some((m) => m.parent_id);
  if (!hasParentLinks && !activeLeafId) return { visible: messages, branchMap: {} };

  const byId = new Map<string, Message>();
  const childrenByParent = new Map<string, string[]>();
  for (const m of messages) {
    byId.set(m.id, m);
    const key = m.parent_id || '__ROOT__';
    const arr = childrenByParent.get(key) || [];
    arr.push(m.id);
    childrenByParent.set(key, arr);
  }

  let leaf = activeLeafId && byId.has(activeLeafId) ? activeLeafId : messages[messages.length - 1].id;
  const visitedDown = new Set<string>();
  while (!visitedDown.has(leaf)) {
    visitedDown.add(leaf);
    const kids = childrenByParent.get(leaf);
    if (!kids || kids.length === 0) break;
    leaf = kids[kids.length - 1];
  }

  const path: Message[] = [];
  const visitedUp = new Set<string>();
  let curr: Message | undefined = byId.get(leaf);
  while (curr && !visitedUp.has(curr.id)) {
    visitedUp.add(curr.id);
    path.push(curr);
    curr = curr.parent_id ? byId.get(curr.parent_id) : undefined;
  }
  path.reverse();

  const branchMap: Record<string, BranchInfo> = {};
  for (const m of path) {
    const key = m.parent_id || '__ROOT__';
    const siblings = childrenByParent.get(key) || [m.id];
    branchMap[m.id] = {
      index: Math.max(0, siblings.indexOf(m.id)),
      total: siblings.length,
      siblings,
    };
  }
  return { visible: path, branchMap };
}

export const App: React.FC = () => {
  const {
    providers,
    presets,
    projects,
    sessions,
    memories,
    plugins,
    activeSession,
    activePresetId,
    activeModal,
    rightRailOpen,
    productMode,
    activeRightTabId,
    rightTabs,
    summaryCardOpen,
    enabledTools,
    isTemporaryChat,
    approvalMode,
    reasoningEffort,
    setActiveSession,
    setActivePresetId,
    setActiveModal,
    setCanvasArtifact,
    openBrowserTab,
    openOutputTab,
    openSourcesTab,
    clearRightTabs,
    setEnabledTools,
    refreshProviders,
    refreshPresets,
    refreshProjects,
    refreshSessions,
    refreshMemories,
    refreshPlugins,
    refreshSettings,
    loadSession,
  } = useAppStore();

  const [activeProjectViewId, setActiveProjectViewId] = useState<string | null>(null);
  const [quickProjectOpen, setQuickProjectOpen] = useState(false);
  const [bindNewProject, setBindNewProject] = useState(false);
  const [binding, setBinding] = useState(false);
  const [quickProjectName, setQuickProjectName] = useState('');
  const [quickProjectPath, setQuickProjectPath] = useState('');
  const [terminalOpen, setTerminalOpen] = useState(false);
  const [libraryViewOpen, setLibraryViewOpen] = useState(false);
  const [navHistory, setNavHistory] = useState<string[]>([]);
  const [navIdx, setNavIdx] = useState(-1);

  const [streamingMessage, setStreamingMessage] = useState<Message | null>(null);
  const [tempMessages, setTempMessages] = useState<Message[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const didInitRef = useRef(false);
  const creatingSessionRef = useRef(false);

  const getDefaultModelPair = useCallback(
    (list: Provider[]): { provider_id: string | null; model: string | null } => {
      const first = list.find((p) => p.is_enabled && p.models.length > 0);
      return first
        ? { provider_id: first.id, model: first.models[0] }
        : { provider_id: null, model: null };
    },
    []
  );

  const ensureSessionModel = useCallback(
    async (detail: SessionDetail, pList: Provider[]): Promise<SessionDetail> => {
      if (detail.provider_id && detail.model) return detail;
      const def = getDefaultModelPair(pList);
      if (!def.provider_id || !def.model) return detail;
      await api.updateSession(detail.id, def);
      return { ...detail, ...def };
    },
    [getDefaultModelPair]
  );

  useEffect(() => {
    if (didInitRef.current) return;
    didInitRef.current = true;
    (async () => {
      try {
        const [pList, , , , , , sList] = await Promise.all([
          refreshProviders(),
          refreshPresets(),
          refreshProjects(),
          refreshMemories(),
          refreshPlugins(),
          refreshSettings(),
          refreshSessions(),
        ]);
        if (sList.length > 0) {
          const loaded = await loadSession(sList[0].id);
          setActiveSession(await ensureSessionModel(loaded, pList));
        } else {
          const def = getDefaultModelPair(pList);
          const created = await api.createSession(def);
          setActiveSession(created);
          await refreshSessions();
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    })();
  }, []);

  const handleCreateSession = useCallback(
    async (projectId?: string | null) => {
      if (isStreaming || creatingSessionRef.current) return;
      const targetProjectId = typeof projectId === 'string' ? projectId : null;
      creatingSessionRef.current = true;
      try {
        setError(null);
        setActiveProjectViewId(null);
        setLibraryViewOpen(false);
        setTempMessages([]);
        clearRightTabs();
        setActivePresetId(null);
        if (
          activeSession &&
          activeSession.messages.length === 0 &&
          (activeSession.project_id ?? null) === targetProjectId
        ) {
          return;
        }
        const existingEmpty = sessions.find(
          (s) =>
            !s.is_archived &&
            (s.project_id ?? null) === targetProjectId &&
            s.message_count === 0
        );
        if (existingEmpty) {
          const loaded = await loadSession(existingEmpty.id);
          setActiveSession(await ensureSessionModel(loaded, providers));
          return;
        }
        const def =
          activeSession?.provider_id && activeSession?.model
            ? { provider_id: activeSession.provider_id, model: activeSession.model }
            : getDefaultModelPair(providers);
        const created = await api.createSession({ ...def, project_id: targetProjectId });
        setActiveSession(created);
        await refreshSessions();
      } finally {
        creatingSessionRef.current = false;
      }
    },
    [
      isStreaming,
      activeSession,
      sessions,
      providers,
      getDefaultModelPair,
      setActiveSession,
      refreshSessions,
      loadSession,
      ensureSessionModel,
      clearRightTabs,
      setActivePresetId,
    ]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setActiveModal(activeModal === 'command' ? null : 'command');
      } else if ((e.ctrlKey || e.metaKey) && e.shiftKey && e.key.toLowerCase() === 'o') {
        e.preventDefault();
        handleCreateSession();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeModal, setActiveModal, handleCreateSession]);

  const { visible: visibleMessages, branchMap } = useMemo(() => {
    if (isTemporaryChat) return { visible: tempMessages, branchMap: {} };
    return computeBranchView(activeSession?.messages || [], activeSession?.active_leaf_id);
  }, [isTemporaryChat, tempMessages, activeSession?.messages, activeSession?.active_leaf_id]);

  const handleSelectSession = async (id: string, recordHistory = true) => {
    if (isStreaming) return;
    setError(null);
    setActiveProjectViewId(null);
    setLibraryViewOpen(false);
    clearRightTabs();
    const loaded = await loadSession(id);
    setActiveSession(await ensureSessionModel(loaded, providers));
    if (recordHistory) {
      setNavHistory((prev) => {
        const sliced = prev.slice(0, navIdx + 1);
        if (sliced[sliced.length - 1] === id) return sliced;
        const next = [...sliced, id].slice(-30);
        setNavIdx(next.length - 1);
        return next;
      });
    }
  };

  const handleGoBack = () => {
    if (navIdx <= 0) return;
    const nextIdx = navIdx - 1;
    setNavIdx(nextIdx);
    handleSelectSession(navHistory[nextIdx], false);
  };

  const handleGoForward = () => {
    if (navIdx >= navHistory.length - 1) return;
    const nextIdx = navIdx + 1;
    setNavIdx(nextIdx);
    handleSelectSession(navHistory[nextIdx], false);
  };

  const handleRenameSession = async (id: string, title: string) => {
    await api.updateSession(id, { title });
    await refreshSessions();
    if (activeSession?.id === id) setActiveSession({ ...activeSession, title });
  };

  const handleMoveSessionToProject = async (sessionId: string, projectId: string | null) => {
    await api.updateSession(sessionId, { project_id: projectId });
    await refreshSessions();
    if (activeSession?.id === sessionId) setActiveSession({ ...activeSession, project_id: projectId });
  };

  const handleTogglePin = async (s: SessionSummary) => {
    await api.updateSession(s.id, { is_pinned: !s.is_pinned });
    await refreshSessions();
  };

  const handleToggleArchive = async (s: SessionSummary) => {
    await api.updateSession(s.id, { is_archived: !s.is_archived });
    await refreshSessions();
  };

  const handleDeleteSession = async (id: string) => {
    if (isStreaming) return;
    await api.deleteSession(id);
    const remaining = await refreshSessions();
    if (activeSession?.id === id) {
      if (remaining.length > 0) {
        const loaded = await loadSession(remaining[0].id);
        setActiveSession(await ensureSessionModel(loaded, providers));
      } else {
        const def = getDefaultModelPair(providers);
        const created = await api.createSession(def);
        setActiveSession(created);
        await refreshSessions();
      }
    }
  };

  const handleSelectModel = async (providerId: string, model: string) => {
    if (!activeSession) return;
    setActiveSession({ ...activeSession, provider_id: providerId, model });
    await api.updateSession(activeSession.id, { provider_id: providerId, model });
    await refreshSessions();
  };

  const handleUpdateSessionParams = async (params: {
    system_prompt: string;
    temperature: number;
  }) => {
    if (!activeSession) return;
    await api.updateSession(activeSession.id, params);
    setActiveSession({ ...activeSession, ...params });
  };

  const handleUsePreset = async (preset: Preset) => {
    setActiveProjectViewId(null);
    setActivePresetId(preset.id);
    if (preset.enabled_tools?.length) setEnabledTools(preset.enabled_tools);
    await handleUpdateSessionParams({
      system_prompt: preset.system_prompt,
      temperature: preset.default_temperature,
    });
  };

  const handleSwitchBranch = async (targetMessageId: string) => {
    if (!activeSession) return;
    setActiveSession({ ...activeSession, active_leaf_id: targetMessageId });
    await api.updateSession(activeSession.id, { active_leaf_id: targetMessageId });
  };

  const handleConfirmTool = async (callId: string, approved: boolean) => {
    if (!activeSession) return;
    setStreamingMessage((prev) =>
      prev
        ? {
            ...prev,
            tool_calls: (prev.tool_calls || []).map((tc) =>
              tc.call_id === callId ? { ...tc, requires_confirmation: false, pending: approved } : tc
            ),
          }
        : prev
    );
    try {
      await api.confirmTool(activeSession.id, callId, approved);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const runChatStreamForSession = async (
    targetSession: SessionDetail,
    payload: ChatRequestPayload,
    optimisticUser?: { content: string; attachments: Attachment[]; parentId: string | null }
  ) => {
    let targetProviderId = payload.provider_id || targetSession.provider_id;
    let targetModel = payload.model || targetSession.model;

    if (!targetProviderId || !targetModel) {
      const def = getDefaultModelPair(providers);
      targetProviderId = def.provider_id;
      targetModel = def.model;
    }
    if (!targetProviderId || !targetModel) {
      setError('请先配置并启用至少一个模型提供商。');
      setActiveModal('providers');
      return;
    }

    setError(null);
    setIsStreaming(true);

    const tempUserId = `temp-user-${Date.now()}`;
    if (optimisticUser) {
      const userMsg: Message = {
        id: tempUserId,
        session_id: targetSession.id,
        parent_id: optimisticUser.parentId,
        role: 'user',
        content: optimisticUser.content,
        attachments: optimisticUser.attachments,
        created_at: new Date().toISOString(),
      };
      if (isTemporaryChat) {
        setTempMessages((prev) => [...prev, userMsg]);
      } else {
        setActiveSession({
          ...targetSession,
          provider_id: targetProviderId,
          model: targetModel,
          active_leaf_id: tempUserId,
          messages: [...targetSession.messages, userMsg],
        });
      }
    }

    const tempAssistantId = `temp-assistant-${Date.now()}`;
    setStreamingMessage({
      id: tempAssistantId,
      session_id: targetSession.id,
      parent_id: optimisticUser ? tempUserId : payload.parent_message_id ?? null,
      role: 'assistant',
      content: '',
      reasoning_content: '',
      tool_calls: [],
      provider_id: targetProviderId,
      model: targetModel,
      created_at: new Date().toISOString(),
    });

    const controller = new AbortController();
    abortRef.current = controller;
    let accumulatedContent = '';
    let accumulatedReasoning = '';
    let accumulatedToolCalls: NonNullable<Message['tool_calls']> = [];

    try {
      await api.streamChat(
        targetSession.id,
        {
          ...payload,
          provider_id: targetProviderId,
          model: targetModel,
          temperature: targetSession.temperature,
          enabled_tools: enabledTools,
          preset_id: activePresetId,
          is_temporary: isTemporaryChat,
          approval_mode: approvalMode,
          reasoning_effort: reasoningEffort,
        },
        (evt) => {
          if (evt.type === 'reasoning') {
            accumulatedReasoning += evt.content;
            setStreamingMessage((prev) =>
              prev ? { ...prev, reasoning_content: accumulatedReasoning } : prev
            );
          } else if (evt.type === 'delta') {
            accumulatedContent += evt.content;
            setStreamingMessage((prev) =>
              prev ? { ...prev, content: accumulatedContent } : prev
            );
          } else if (evt.type === 'tool_call') {
            accumulatedToolCalls = [
              ...accumulatedToolCalls,
              {
                call_id: evt.call_id,
                name: evt.name,
                arguments: evt.arguments,
                pending: true,
                requires_confirmation: evt.requires_confirmation,
              },
            ];
            setStreamingMessage((prev) =>
              prev ? { ...prev, tool_calls: accumulatedToolCalls } : prev
            );
          } else if (evt.type === 'tool_confirm_required') {
            const exists = accumulatedToolCalls.some((tc) => tc.call_id === evt.call_id);
            accumulatedToolCalls = exists
              ? accumulatedToolCalls.map((tc) =>
                  tc.call_id === evt.call_id
                    ? { ...tc, pending: true, requires_confirmation: true }
                    : tc
                )
              : [
                  ...accumulatedToolCalls,
                  {
                    call_id: evt.call_id,
                    name: evt.name,
                    arguments: evt.arguments,
                    pending: true,
                    requires_confirmation: true,
                  },
                ];
            setStreamingMessage((prev) =>
              prev ? { ...prev, tool_calls: accumulatedToolCalls } : prev
            );
          } else if (evt.type === 'tool_result') {
            accumulatedToolCalls = accumulatedToolCalls.map((tc) =>
              tc.call_id === evt.call_id ? { ...tc, pending: false, output: evt.output } : tc
            );
            setStreamingMessage((prev) =>
              prev ? { ...prev, tool_calls: accumulatedToolCalls } : prev
            );
          } else if (evt.type === 'error') {
            setError(evt.message);
          }
        },
        controller.signal
      );

      if (isTemporaryChat) {
        setTempMessages((prev) => [...prev, {
          id: `temp-done-${Date.now()}`,
          session_id: targetSession.id,
          role: 'assistant',
          content: accumulatedContent,
          reasoning_content: accumulatedReasoning || null,
          tool_calls: accumulatedToolCalls,
          model: targetModel,
          created_at: new Date().toISOString(),
        }]);
      }

      if (payload.canvas_mode && accumulatedContent.trim()) {
        const codeMatch = accumulatedContent.match(/```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/);
        if (codeMatch) {
          openOutputTab({
            title: `Canvas Output.${(codeMatch[1] || 'txt').toLowerCase()}`,
            language: (codeMatch[1] || 'text').toLowerCase(),
            code: codeMatch[2].trim(),
          });
        } else {
          openOutputTab({
            title: 'Canvas Document.md',
            language: 'markdown',
            code: accumulatedContent,
          });
        }
      }

      // Honor Settings -> Speech -> Auto-read replies & Notifications -> Responses
      const latestSettings = useAppStore.getState().settings;
      if (accumulatedContent.trim()) {
        if (latestSettings.speech_auto_read && 'speechSynthesis' in window) {
          window.speechSynthesis.cancel();
          const utter = new SpeechSynthesisUtterance(accumulatedContent.slice(0, 1200));
          const vName =
            typeof latestSettings.speech_voice === 'string' ? latestSettings.speech_voice : '';
          if (vName) {
            const found = window.speechSynthesis.getVoices().find((v) => v.name === vName);
            if (found) utter.voice = found;
          }
          utter.rate = typeof latestSettings.speech_rate === 'number' ? latestSettings.speech_rate : 1.0;
          window.speechSynthesis.speak(utter);
        }
        if (
          latestSettings.notify_responses &&
          document.hidden &&
          'Notification' in window &&
          Notification.permission === 'granted'
        ) {
          new Notification('ChatGPT 回复已完成', {
            body: accumulatedContent.slice(0, 100),
          });
        }
      }
    } catch (err) {
      if (!(err instanceof DOMException && err.name === 'AbortError')) {
        setError(err instanceof Error ? err.message : String(err));
      }
    } finally {
      abortRef.current = null;
      setStreamingMessage(null);
      setIsStreaming(false);
      if (!isTemporaryChat) {
        try {
          await loadSession(targetSession.id);
          await refreshSessions();
          await refreshMemories();
          if (targetSession.project_id) {
            void git.refreshGit();
          }
        } catch {
          // ignore
        }
      }
    }
  };

  const handleSendMessage = (
    content: string,
    attachments: Attachment[],
    modes?: { study_mode?: boolean; canvas_mode?: boolean; think_longer?: boolean }
  ) => {
    if (!activeSession) return;
    const parentId =
      visibleMessages.length > 0 ? visibleMessages[visibleMessages.length - 1].id : null;
    runChatStreamForSession(
      activeSession,
      {
        content,
        parent_message_id: parentId,
        attachment_ids: attachments.map((a) => a.id),
        study_mode: modes?.study_mode,
        canvas_mode: modes?.canvas_mode,
        think_longer: modes?.think_longer,
      },
      { content, attachments, parentId }
    );
  };

  const handleStartChatInProject = async (projectId: string, promptText: string) => {
    const def =
      activeSession?.provider_id && activeSession?.model
        ? { provider_id: activeSession.provider_id, model: activeSession.model }
        : getDefaultModelPair(providers);
    const created = await api.createSession({ ...def, project_id: projectId });
    setActiveSession(created);
    setActiveProjectViewId(null);
    await refreshSessions();
    await runChatStreamForSession(
      created,
      { content: promptText, parent_message_id: null },
      { content: promptText, attachments: [], parentId: null }
    );
  };

  const bindProject = async (projectId: string | null) => {
    if (!activeSession || activeSession.messages.length || isStreaming || binding || isTemporaryChat) return;
    setBinding(true);
    try {
      await api.updateSession(activeSession.id, { project_id: projectId });
      const now = useAppStore.getState().activeSession;
      if (now?.id === activeSession.id) {
        clearRightTabs();
        setTerminalOpen(false);
        setActiveSession({ ...now, project_id: projectId });
        setError(null);
      }
      await refreshSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : '切换项目失败');
    } finally {
      setBinding(false);
    }
  };

  const handleQuickCreateProjectSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = quickProjectName.trim();
    if (!trimmed) return;
    const created = await api.createProject({
      name: trimmed,
      description: '',
      system_prompt: '',
      workspace_path: quickProjectPath.trim(),
    });
    setQuickProjectName('');
    setQuickProjectPath('');
    setQuickProjectOpen(false);
    await refreshProjects();
    if (bindNewProject) await bindProject(created.id);
    else setActiveProjectViewId(created.id);
  };

  const handleEditResend = (message: Message, newContent: string) => {
    if (!activeSession) return;
    runChatStreamForSession(
      activeSession,
      {
        content: newContent,
        branch_mode: true,
        parent_message_id: message.parent_id ?? null,
      },
      { content: newContent, attachments: [], parentId: message.parent_id ?? null }
    );
  };

  const handleRegenerate = (
    message: Message,
    override?: { providerId: string; model: string }
  ) => {
    if (!activeSession) return;
    runChatStreamForSession(activeSession, {
      branch_mode: true,
      parent_message_id: message.parent_id ?? null,
      provider_id: override?.providerId,
      model: override?.model,
    });
  };

  const handleForkSession = async (upToMessageId?: string) => {
    if (!activeSession) return;
    try {
      const forked = await api.forkSession(activeSession.id, upToMessageId);
      setActiveSession(forked);
      await refreshSessions();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleCanvasAskAI = (instruction: string, code: string, language: string) => {
    const prompt = `${instruction}\n\n当前 Canvas (${language}) 代码如下：\n\`\`\`${language}\n${code}\n\`\`\``;
    handleSendMessage(prompt, []);
  };

  const activeProjectObj = projects.find((p) => p.id === activeProjectViewId) || null;
  const codexSdkProvider = useMemo(
    () => providers.find((p) => p.provider_type === 'codex_sdk' && p.is_enabled) || null,
    [providers]
  );
  const isUsingCodexSdk = useMemo(() => {
    const activeProv = providers.find((p) => p.id === activeSession?.provider_id);
    return activeProv?.provider_type === 'codex_sdk';
  }, [providers, activeSession?.provider_id]);
  const handleEnableCodexSdk = async () => {
    setError(null);
    try {
      let target = codexSdkProvider;
      if (!target || !target.models.length) {
        target = await api.enableCodexProvider();
        await refreshProviders();
      }
      if (activeSession && target.models.length > 0) {
        await handleSelectModel(target.id, target.models[0]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const effectiveProjectId = activeSession?.project_id || null;
  const workspace = projects.find(p => p.id === effectiveProjectId)?.workspace_path;
  const tabKind = rightTabs.find(t => t.id === activeRightTabId)?.kind;
  const watch = rightRailOpen && (tabKind === 'changes' || tabKind === 'files' || tabKind === 'output');
  const git = useProjectGit(workspace && !activeProjectObj && !libraryViewOpen && (productMode === 'codex' || watch)
    ? effectiveProjectId : null, watch);
  const effectiveProjectName =
    projects.find((p) => p.id === effectiveProjectId)?.name || null;
  const activeProjectSessions = useMemo(
    () => (activeProjectViewId ? sessions.filter((s) => s.project_id === activeProjectViewId) : []),
    [sessions, activeProjectViewId]
  );

  return (
    <div data-mode={productMode} className="h-screen w-screen flex overflow-hidden bg-[var(--bg-main)] text-[var(--text-primary)]">
      <Sidebar
        activeProjectViewId={activeProjectViewId}
        libraryViewOpen={libraryViewOpen}
        onOpenLibrary={() => {
          clearRightTabs();
          setActiveProjectViewId(null);
          setLibraryViewOpen(true);
        }}
        onOpenProjectView={(pid) => {
          clearRightTabs();
          setLibraryViewOpen(false);
          setActiveProjectViewId(pid);
        }}
        onQuickCreateProject={() => { setBindNewProject(false); setQuickProjectOpen(true); }}
        onSelectSession={handleSelectSession}
        onCreateSession={handleCreateSession}
        onUsePreset={handleUsePreset}
        onRenameSession={handleRenameSession}
        onMoveSessionToProject={handleMoveSessionToProject}
        onTogglePin={handleTogglePin}
        onToggleArchive={handleToggleArchive}
        onDeleteSession={handleDeleteSession}
      />

      <div className="flex-1 flex flex-col min-w-0 h-full overflow-hidden">
        <div className="flex-1 flex min-w-0 min-h-0 overflow-hidden">
          {libraryViewOpen ? (
            <LibraryView
              onSelectSession={(sid) => handleSelectSession(sid)}
              onCreateImageChat={() => {
                setLibraryViewOpen(false);
                if (!enabledTools.includes('image_gen')) {
                  useAppStore.getState().toggleTool('image_gen');
                }
                handleCreateSession(null);
              }}
            />
          ) : activeProjectObj ? (
            <ProjectWorkspace
              project={activeProjectObj}
              projectSessions={activeProjectSessions}
              onStartChatInProject={handleStartChatInProject}
              onSelectSession={handleSelectSession}
              onDeleteSession={handleDeleteSession}
              onSelectModel={handleSelectModel}
              onProjectUpdated={async () => {
                await refreshProjects();
              }}
              onProjectDeleted={async (pid) => {
                await api.deleteProject(pid);
                setActiveProjectViewId(null);
                await refreshProjects();
                await refreshSessions();
              }}
              onOpenTerminal={() => setTerminalOpen((v) => !v)}
            />
          ) : (
            <ChatView
              git={git.gitInfo}
              onChooseProject={bindProject}
              onCreateProject={() => { setBindNewProject(true); setQuickProjectOpen(true); }}
              binding={binding}
              visibleMessages={visibleMessages}
              branchInfoMap={branchMap}
              streamingMessage={streamingMessage}
              isStreaming={isStreaming}
              error={error}
              onClearError={() => setError(null)}
              onCreateSession={() => handleCreateSession()}
              onSelectModel={handleSelectModel}
              onUpdateSessionParams={handleUpdateSessionParams}
              onSendMessage={handleSendMessage}
              onStopStreaming={() => abortRef.current?.abort()}
              onSwitchBranch={handleSwitchBranch}
              onEditResend={handleEditResend}
              onRegenerate={handleRegenerate}
              onOpenSources={(s) => openSourcesTab(s)}
              onOpenUrl={(url, title) => openBrowserTab(url, title)}
              onConfirmTool={handleConfirmTool}
              onForkSession={() => handleForkSession()}
              onBranchFromMessage={(mid) => handleForkSession(mid)}
              onToggleTerminal={() => setTerminalOpen((v) => !v)}
              canGoBack={navIdx > 0}
              canGoForward={navIdx < navHistory.length - 1}
              onGoBack={handleGoBack}
              onGoForward={handleGoForward}
              isUsingCodexSdk={isUsingCodexSdk}
              hasCodexSdkProvider={Boolean(codexSdkProvider)}
              onEnableCodexSdk={handleEnableCodexSdk}
              summaryCard={
                summaryCardOpen && !activeProjectObj && !libraryViewOpen ? (
                  <ChatSummaryCard
                    messages={visibleMessages}
                    projectId={effectiveProjectId}
                    projectName={effectiveProjectName}
                    onOpenCanvas={setCanvasArtifact}
                    onOpenAllSources={(s) => openSourcesTab(s)}
                  />
                ) : null
              }
              rightPanel={
                rightRailOpen ? (addComment) => (
                  <RightRail
                    onComment={addComment}
                    key={effectiveProjectId}
                    git={git}
                    messages={visibleMessages}
                    projectId={effectiveProjectId}
                    projectName={effectiveProjectName}
                    onOpenCanvas={setCanvasArtifact}
                    onOpenAllSources={(s) => openSourcesTab(s)}
                    onAskAI={handleCanvasAskAI}
                    onAskAboutPage={({ url, title, comment, excerpt }) => {
                      const ctx = excerpt
                        ? `\n\n网页摘录（${title} - ${url}）：\n> ${excerpt.slice(0, 800).replace(/\n/g, '\n> ')}`
                        : `\n\n参考网页：${title} (${url})`;
                      handleSendMessage(`${comment}${ctx}`, []);
                    }}
                  />
                ) : undefined
              }
            />
          )}
        </div>

        <TerminalDrawer
          key={activeProjectObj?.id || activeSession?.project_id || 'unbound'}
          isOpen={terminalOpen}
          projectId={activeProjectObj?.id || activeSession?.project_id || null}
          onClose={() => setTerminalOpen(false)}
        />
      </div>

      {/* Lightweight Create Project Modal (with local workspace_path binding) */}
      {quickProjectOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-sm p-4"
          onClick={() => setQuickProjectOpen(false)}
        >
          <form
            onSubmit={handleQuickCreateProjectSubmit}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-2xl p-6 space-y-4"
          >
            <h3 className="text-base font-semibold">新建工程项目</h3>
            <p className="text-xs text-[var(--text-muted)]">
              绑定本地工程目录后，Agent 可直接读取代码、搜索文件并在审批后执行命令。
            </p>
            <div className="space-y-3">
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">项目名称 *</label>
                <input
                  autoFocus
                  type="text"
                  required
                  value={quickProjectName}
                  onChange={(e) => setQuickProjectName(e.target.value)}
                  placeholder="例如：ai-chat-agent / REA"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-sm focus:outline-none"
                />
              </div>
              <div>
                <label className="block text-xs text-[var(--text-secondary)] mb-1">
                  本地工程目录路径（可选）
                </label>
                <input
                  type="text"
                  value={quickProjectPath}
                  onChange={(e) => setQuickProjectPath(e.target.value)}
                  placeholder="例如：J:\ai-chat-agent"
                  className="w-full px-3.5 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono focus:outline-none"
                />
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-1">
              <button
                type="button"
                onClick={() => setQuickProjectOpen(false)}
                className="px-4 py-1.5 rounded-full text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]"
              >
                取消
              </button>
              <button
                type="submit"
                disabled={!quickProjectName.trim()}
                className="px-5 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-30 text-xs font-semibold"
              >
                创建项目
              </button>
            </div>
          </form>
        </div>
      )}

      <CommandPalette
        onSelectSession={handleSelectSession}
        onCreateSession={() => handleCreateSession()}
      />

      <ProviderModal
        isOpen={activeModal === 'providers'}
        onClose={() => setActiveModal(null)}
        providers={providers}
        onChanged={async () => {
          const list = await refreshProviders();
          if (activeSession && (!activeSession.provider_id || !activeSession.model)) {
            const def = getDefaultModelPair(list);
            if (def.provider_id && def.model) {
              await handleSelectModel(def.provider_id, def.model);
            }
          }
        }}
      />

      <PresetModal
        isOpen={activeModal === 'presets'}
        onClose={() => setActiveModal(null)}
        presets={presets}
        onChanged={async () => {
          await refreshPresets();
        }}
        onApplyPreset={activeSession ? handleUsePreset : undefined}
      />

      <ProjectModal
        isOpen={activeModal === 'projects'}
        onClose={() => setActiveModal(null)}
        projects={projects}
        onChanged={async () => {
          await refreshProjects();
        }}
      />

      <MemoryModal
        isOpen={activeModal === 'memories'}
        onClose={() => setActiveModal(null)}
        memories={memories}
        onChanged={async () => {
          await refreshMemories();
        }}
      />

      <PluginModal
        isOpen={activeModal === 'plugins'}
        onClose={() => setActiveModal(null)}
        plugins={plugins}
        onChanged={async () => {
          await refreshPlugins();
        }}
      />

      <AutomationsModal
        isOpen={activeModal === 'automations'}
        onClose={() => setActiveModal(null)}
        onOpenSession={(sid) => handleSelectSession(sid)}
      />

      <SettingsModal
        isOpen={activeModal === 'settings'}
        onClose={() => setActiveModal(null)}
      />
    </div>
  );
};

export default App;
