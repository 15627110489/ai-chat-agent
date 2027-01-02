import type { Attachment, ReasoningEffort, SandboxMode, SessionSummary } from '@app/contracts';
import { useCallback, useEffect, useRef, useState } from 'react';
import { apiClient } from '../api/client';
import { streamChat } from '../api/sseClient';
import { findLatestDescendant } from '../store/messageTree';
import { useChatCoreStore } from '../store/useChatCoreStore';
import type { CanvasArtifact } from '../components/MessagePartView';

interface UseChatWorkspaceOptions {
  onSessionLoaded?: (detail: { projectId: string | null; reasoningEffort: ReasoningEffort }) => void;
  onCanvasPatch?: (artifact: CanvasArtifact) => void;
  getTurnOptions: () => {
    sandboxMode: SandboxMode;
    reasoningEffort: ReasoningEffort;
    model?: string | null;
    temporaryChat: boolean;
    activeSkills: string[];
    studyMode: boolean;
    canvasMode: boolean;
    thinkLonger: boolean;
    clearSkills: () => void;
  };
  onInit?: () => void;
}

export function useChatWorkspace(options: UseChatWorkspaceOptions) {
  const store = useChatCoreStore();
  const [sessions, setSessions] = useState<SessionSummary[]>([]);
  const [engineMode, setEngineMode] = useState('codex');
  const [sandboxMode, setSandboxMode] = useState<SandboxMode>('read_only');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const abortRef = useRef<AbortController | null>(null);
  const optionsRef = useRef(options);
  optionsRef.current = options;

  const refreshSessions = useCallback(async () => {
    const list = await apiClient.listSessions();
    setSessions(list);
    return list;
  }, []);

  const loadSession = useCallback(
    async (sessionId: string) => {
      const detail = await apiClient.getSession(sessionId);
      store.setSessionSnapshot(detail.id, detail.messages, detail.active_leaf_id);
      setSandboxMode(detail.sandbox_mode);
      optionsRef.current.onSessionLoaded?.({
        projectId: detail.project_id,
        reasoningEffort: detail.reasoning_effort,
      });
    },
    [store.setSessionSnapshot],
  );

  useEffect(() => {
    void (async () => {
      const health = await apiClient.health();
      setEngineMode(health.mode);
      optionsRef.current.onInit?.();
      const list = await refreshSessions();
      if (list[0]) {
        await loadSession(list[0].id);
      }
    })();
  }, [loadSession, refreshSessions]);

  const createSession = useCallback(
    async (projectId?: string) => {
      const created = await apiClient.createSession(projectId ? { project_id: projectId } : undefined);
      await refreshSessions();
      await loadSession(created.id);
      return created;
    },
    [loadSession, refreshSessions],
  );

  const runTurn = useCallback(
    async (turn: { content?: string; parentMessageId?: string | null; branchMode?: boolean }) => {
      let targetSessionId = store.currentSessionId;
      if (!targetSessionId) {
        const created = await apiClient.createSession();
        targetSessionId = created.id;
        await refreshSessions();
        store.setSessionSnapshot(created.id, [], null);
      }

      const attachmentIds = turn.branchMode ? [] : attachments.map((a) => a.id);
      if (!turn.branchMode && turn.content) {
        store.appendLocalUserMessage({
          id: `temp_${Date.now()}`,
          session_id: targetSessionId,
          parent_id: turn.parentMessageId ?? store.activeLeafId,
          role: 'user',
          parts: [{ type: 'text', text: turn.content }],
          created_at: new Date().toISOString(),
        });
      }

      const turnOpts = optionsRef.current.getTurnOptions();
      const controller = new AbortController();
      abortRef.current = controller;
      store.startStreaming();
      setAttachments([]);
      turnOpts.clearSkills();

      let errorMessage: string | null = null;
      try {
        await streamChat(
          targetSessionId,
          {
            content: turn.content ?? null,
            parent_message_id: turn.parentMessageId,
            branch_mode: Boolean(turn.branchMode),
            attachment_ids: attachmentIds,
            sandbox_mode: turnOpts.sandboxMode,
            reasoning_effort: turnOpts.reasoningEffort,
            model: turnOpts.model ?? undefined,
            active_skills: turnOpts.activeSkills,
            study_mode: turnOpts.studyMode,
            canvas_mode: turnOpts.canvasMode,
            think_longer: turnOpts.thinkLonger,
          },
          {
            signal: controller.signal,
            temporaryChat: turnOpts.temporaryChat,
            onEvent: (event) => {
              store.applyStreamEvent(event);
              if (event.type === 'canvas_patch') {
                optionsRef.current.onCanvasPatch?.({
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
        store.finishStreaming(errorMessage);
        await refreshSessions();
      }
    },
    [attachments, loadSession, refreshSessions, store],
  );

  const stopTurn = useCallback(async () => {
    abortRef.current?.abort();
    if (store.currentSessionId) {
      await apiClient.abortSession(store.currentSessionId);
    }
  }, [store.currentSessionId]);

  const selectBranch = useCallback(
    async (nodeId: string) => {
      if (!store.currentSessionId || store.streaming.isStreaming) return;
      const targetLeaf = findLatestDescendant(store.messages, nodeId);
      store.setActiveLeafId(targetLeaf);
      await apiClient.updateSession(store.currentSessionId, { active_leaf_id: targetLeaf });
    },
    [store],
  );

  const uploadFile = useCallback(
    async (file: File) => {
      const saved = await apiClient.uploadAttachment(file, store.currentSessionId);
      setAttachments((prev) => [...prev, saved]);
    },
    [store.currentSessionId],
  );

  const deleteSession = useCallback(
    async (id: string) => {
      await apiClient.deleteSession(id);
      const list = await refreshSessions();
      if (store.currentSessionId === id) {
        if (list[0]) await loadSession(list[0].id);
        else store.setSessionSnapshot(null, [], null);
      }
    },
    [loadSession, refreshSessions, store],
  );

  return {
    ...store,
    sessions,
    engineMode,
    sandboxMode,
    setSandboxMode,
    attachments,
    removeAttachment: (id: string) => setAttachments((prev) => prev.filter((a) => a.id !== id)),
    refreshSessions,
    loadSession,
    createSession,
    runTurn,
    stopTurn,
    selectBranch,
    uploadFile,
    deleteSession,
  };
}
