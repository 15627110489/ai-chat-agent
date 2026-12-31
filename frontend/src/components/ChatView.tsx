import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BookOpen,
  Brain,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eye,
  FileEdit,
  FileText,
  FolderKanban,
  ListChecks,
  GitFork,
  Globe,
  Image as ImageIcon,
  Loader2,
  Mic,
  MicOff,
  Minimize2,
  MoreHorizontal,
  PanelLeftOpen,
  PanelRight,
  Plug,
  Plus,
  SearchCheck,
  Share,
  ShieldCheck,
  SlidersHorizontal,
  Square,
  SquarePen,
  Terminal,
  UploadCloud,
  X,
  Zap,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore, type ApprovalMode, type ReasoningEffort } from '../store/useAppStore';
import { CodexWorkspace, TaskIdeas } from './CodexWorkspace';
import type { ProjectGitSummary, Attachment, GoalItem, Message, Preset } from '../types';
import { ModelSelector } from './ModelSelector';
import { BranchInfo, MessageItem } from './MessageItem';
import type { CitationSource } from './SourcesDrawer';

interface ChatViewProps {
  git: ProjectGitSummary | null;
  onChooseProject: (id: string | null) => void;
  onCreateProject: () => void;
  binding: boolean;
  visibleMessages: Message[];
  branchInfoMap: Record<string, BranchInfo>;
  streamingMessage: Message | null;
  isStreaming: boolean;
  error: string | null;
  onClearError: () => void;
  onCreateSession: () => void;
  onSelectModel: (providerId: string, model: string) => void;
  onUpdateSessionParams: (params: { system_prompt: string; temperature: number }) => Promise<void>;
  onSendMessage: (
    content: string,
    attachments: Attachment[],
    modes?: { study_mode?: boolean; canvas_mode?: boolean; think_longer?: boolean }
  ) => void;
  onStopStreaming: () => void;
  onSwitchBranch: (targetMessageId: string) => void;
  onEditResend: (message: Message, newContent: string) => void;
  onRegenerate: (message: Message, override?: { providerId: string; model: string }) => void;
  onOpenSources: (sources: CitationSource[]) => void;
  onOpenUrl?: (url: string, title?: string) => void;
  onConfirmTool: (callId: string, approved: boolean) => void;
  onForkSession?: () => void;
  onBranchFromMessage?: (messageId: string) => void;
  onToggleTerminal?: () => void;
  canGoBack?: boolean;
  canGoForward?: boolean;
  onGoBack?: () => void;
  onGoForward?: () => void;
  isUsingCodexSdk?: boolean;
  hasCodexSdkProvider?: boolean;
  onEnableCodexSdk?: () => void;
  summaryCard?: React.ReactNode;
  rightPanel?: (addComment: (text: string) => void) => React.ReactNode;
}

const APPROVAL_META: Record<
  ApprovalMode,
  { label: string; desc: string; icon: React.ComponentType<{ className?: string }> }
> = {
  ask: { label: '请求审批', desc: '写文件/命令执行前弹窗确认', icon: ShieldCheck },
  auto: { label: '自动批准', desc: '自动执行所有授权工具', icon: Zap },
  read_only: { label: '只读', desc: '仅允许读取文件与搜索', icon: Eye },
};

export const ChatView: React.FC<ChatViewProps> = ({
  visibleMessages,
  branchInfoMap,
  streamingMessage,
  isStreaming,
  error,
  onClearError,
  onCreateSession,
  onSelectModel,
  onUpdateSessionParams,
  onSendMessage,
  onStopStreaming,
  onSwitchBranch,
  onEditResend,
  onRegenerate,
  onOpenSources,
  onOpenUrl,
  onConfirmTool,
  onForkSession,
  onBranchFromMessage,
  onToggleTerminal,
  onChooseProject, onCreateProject, git, binding,
  canGoBack,
  canGoForward,
  onGoBack,
  onGoForward,
  isUsingCodexSdk,
  hasCodexSdkProvider,
  onEnableCodexSdk,
  summaryCard,
  rightPanel,
}) => {
  const {
    productMode, openSpecialTab,
    sidebarOpen,
    setSidebarOpen,
    rightRailOpen,
    rightTabs,
    summaryCardOpen,
    setSummaryCardOpen,
    toggleRightPanel,
    activeSession,
    providers,
    presets,
    projects,
    settings,
    activePresetId,
    setActivePresetId,
    enabledTools,
    toggleTool,
    isTemporaryChat,
    setTemporaryChat,
    approvalMode,
    setApprovalMode,
    reasoningEffort,
    setReasoningEffort,
    setActiveModal,
    setCanvasArtifact,
  } = useAppStore();

  const codex = productMode === 'codex';
  const currentProject = projects.find(p => p.id === activeSession?.project_id);
  const hasWorkspace = Boolean(currentProject?.workspace_path);
  const [slashIndex, setSlashIndex] = useState(0);
  const [dismissed, setDismissed] = useState(false);
  const [input, setInput] = useState('');
  const draftsRef = useRef<Record<string, string>>({});
  const prevSessionIdRef = useRef<string | null>(null);

  const [pendingAttachments, setPendingAttachments] = useState<Attachment[]>([]);
  const [uploading, setUploading] = useState(false);
  const [draggingOver, setDraggingOver] = useState(false);
  const [listening, setListening] = useState(false);
  const [plusMenuOpen, setPlusMenuOpen] = useState(false);
  const [approvalMenuOpen, setApprovalMenuOpen] = useState(false);
  const [moreActionsOpen, setMoreActionsOpen] = useState(false);
  const [paramsOpen, setParamsOpen] = useState(false);
  const [goalsOpen, setGoalsOpen] = useState(false);
  const [newGoalTitle, setNewGoalTitle] = useState('');
  const [compacting, setCompacting] = useState(false);
  const [compactNotice, setCompactNotice] = useState<string | null>(null);
  const [studyMode, setStudyMode] = useState(false);
  const [canvasMode, setCanvasMode] = useState(false);
  const [thinkLonger, setThinkLonger] = useState(false);
  const [deepResearchMode, setDeepResearchMode] = useState(false);
  const [quotedText, setQuotedText] = useState('');
  const [selectionPopup, setSelectionPopup] = useState<{ text: string; x: number; y: number } | null>(null);
  const [sysPromptDraft, setSysPromptDraft] = useState('');
  const [tempDraft, setTempDraft] = useState(0.7);
  const [showScrollBottom, setShowScrollBottom] = useState(false);

  const commandsRef = useRef<HTMLDivElement>(null);
  const plusMenuRef = useRef<HTMLDivElement>(null);
  const approvalMenuRef = useRef<HTMLDivElement>(null);
  const moreActionsRef = useRef<HTMLDivElement>(null);
  const paramsRef = useRef<HTMLDivElement>(null);
  const scrollContainerRef = useRef<HTMLDivElement>(null);
  const autoScrollRef = useRef(true);
  const bottomRef = useRef<HTMLDivElement>(null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (plusMenuRef.current && !plusMenuRef.current.contains(e.target as Node)) {
        setPlusMenuOpen(false);
      }
      if (approvalMenuRef.current && !approvalMenuRef.current.contains(e.target as Node)) {
        setApprovalMenuOpen(false);
      }
      if (moreActionsRef.current && !moreActionsRef.current.contains(e.target as Node)) {
        setMoreActionsOpen(false);
      }
      if (paramsRef.current && !paramsRef.current.contains(e.target as Node)) {
        setParamsOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setPlusMenuOpen(false);
        setApprovalMenuOpen(false);
        setMoreActionsOpen(false);
        setParamsOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    document.addEventListener('keydown', onKeyDown);
    return () => {
      document.removeEventListener('mousedown', onDocClick);
      document.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  useEffect(() => {
    setSlashIndex(0);
    setDismissed(false);
    const prevId = prevSessionIdRef.current;
    const nextId = activeSession?.id ?? null;
    if (prevId && prevId !== nextId) draftsRef.current[prevId] = input;
    if (nextId && prevId !== nextId) setInput(draftsRef.current[nextId] || '');
    prevSessionIdRef.current = nextId;
  }, [activeSession?.id]);

  useEffect(() => {
    if (activeSession) {
      setSysPromptDraft(activeSession.system_prompt || '');
      setTempDraft(activeSession.temperature ?? 0.7);
    }
  }, [activeSession?.id, activeSession?.system_prompt, activeSession?.temperature]);

  useEffect(() => {
    const el = textareaRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 180)}px`;
  }, [input]);

  const handleThreadScroll = () => {
    const el = scrollContainerRef.current;
    if (!el) return;
    const dist = el.scrollHeight - el.scrollTop - el.clientHeight;
    autoScrollRef.current = dist < 120;
    setShowScrollBottom(dist > 220);
  };

  useEffect(() => {
    if (autoScrollRef.current) {
      bottomRef.current?.scrollIntoView({ behavior: isStreaming ? 'auto' : 'smooth' });
    }
  }, [visibleMessages.length, streamingMessage?.content, streamingMessage?.reasoning_content, isStreaming]);

  const handleFiles = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (!files.length) return;
    setUploading(true);
    try {
      const uploaded: Attachment[] = [];
      for (const f of files) {
        const att = await api.uploadAttachment(f, { session_id: activeSession?.id });
        uploaded.push(att);
      }
      setPendingAttachments((prev) => [...prev, ...uploaded]);
    } finally {
      setUploading(false);
    }
  };

  const handlePaste = (e: React.ClipboardEvent) => {
    const items = Array.from(e.clipboardData.items);
    const files = items
      .filter((i) => i.kind === 'file')
      .map((i) => i.getAsFile())
      .filter((f): f is File => Boolean(f));
    if (files.length > 0) handleFiles(files);
  };

  const handleVoiceInput = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => unknown; webkitSpeechRecognition?: new () => unknown })
        .SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => unknown }).webkitSpeechRecognition;
    if (!SpeechRec) return;
    const rec = new SpeechRec() as {
      lang: string;
      interimResults: boolean;
      onresult: (e: { results: { [k: number]: { [k: number]: { transcript: string } } } }) => void;
      onend: () => void;
      start: () => void;
    };
    rec.lang = 'zh-CN';
    rec.interimResults = false;
    setListening(true);
    rec.onresult = (e) => {
      const transcript = e.results?.[0]?.[0]?.transcript || '';
      if (transcript) setInput((prev) => (prev ? `${prev} ${transcript}` : transcript));
    };
    rec.onend = () => setListening(false);
    rec.start();
  };

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (!(event.ctrlKey || event.metaKey) || !event.shiftKey || event.code !== 'KeyB' || event.repeat) return;
      if (useAppStore.getState().activeModal || document.querySelector('.workspace-rail[data-full="true"]')) return;
      event.preventDefault();
      toggleRightPanel();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [toggleRightPanel]);

  const slashCommands = [
    ...(codex ? [
      { cmd: '/goals', desc: '查看任务清单', run: () => setGoalsOpen(v => !v) },
      ...(hasWorkspace ? [
        { cmd: '/diff', desc: '查看代码变更', run: () => openSpecialTab('changes') },
        { cmd: '/files', desc: '打开项目文件', run: () => openSpecialTab('files') },
        { cmd: '/terminal', desc: '切换终端', run: () => onToggleTerminal?.() },
      ] : []),
    ] : []),
    { cmd: '/web', desc: '切换联网搜索', run: () => toggleTool('web_search') },
    { cmd: '/code', desc: '切换 Python 代码解释器', run: () => toggleTool('code_interpreter') },
    { cmd: '/plugins', desc: '切换外部插件 (MCP / OpenAPI)', run: () => toggleTool('plugins') },
    { cmd: '/image', desc: '切换画图工具', run: () => toggleTool('image_gen') },
    { cmd: '/temp', desc: '切换临时对话', run: () => setTemporaryChat(!isTemporaryChat) },
    { cmd: '/settings', desc: '打开设置中心', run: () => setActiveModal('settings') },
  ];

  const showSlashMenu = !dismissed && input.startsWith('/') && !input.includes(' ') && !input.includes('\n');
  const filteredSlash = showSlashMenu
    ? slashCommands.filter((s) => s.cmd.startsWith(input.toLowerCase()))
    : [];

  const chooseCommand = (item: typeof slashCommands[number]) => {
    setInput('');
    setSlashIndex(0);
    item.run();
    textareaRef.current?.focus();
  };
  const draft = (text: string) => {
    setInput(text);
    setDismissed(false);
    setSlashIndex(0);
    textareaRef.current?.focus();
  };

  const handleCompactSession = async () => {
    if (!activeSession || compacting) return;
    setCompacting(true);
    setCompactNotice(null);
    try {
      const res = await api.compactSession(activeSession.id);
      if (res.compacted) {
        useAppStore.getState().setActiveSession({
          ...activeSession,
          compacted_summary: res.summary,
        });
        setCompactNotice(`已压缩 ${res.message_count} 条历史消息为精炼摘要`);
        setTimeout(() => setCompactNotice(null), 4000);
      }
    } finally {
      setCompacting(false);
    }
  };

  const handleSaveGoals = async (nextGoals: GoalItem[]) => {
    if (!activeSession) return;
    const updated = await api.updateSessionGoals(activeSession.id, nextGoals);
    useAppStore.getState().setActiveSession({ ...activeSession, goals: updated.goals || nextGoals });
  };

  const handleSubmit = (e?: React.FormEvent) => {
    e?.preventDefault();
    const trimmed = input.trim();
    if ((!trimmed && pendingAttachments.length === 0) || isStreaming || binding || uploading) return;
    if (trimmed.toLowerCase() === '/compact') {
      setInput('');
      handleCompactSession();
      return;
    }

    const exactSlash = slashCommands.find((s) => s.cmd === trimmed.toLowerCase());
    if (exactSlash && !dismissed) {
      exactSlash.run();
      setInput('');
      return;
    }

    if (!providers.some(p => p.is_enabled && p.models.length)) {
      setActiveModal('providers');
      return;
    }
    setInput('');
    if (activeSession?.id) draftsRef.current[activeSession.id] = '';
    if (textareaRef.current) textareaRef.current.style.height = 'auto';

    const atts = [...pendingAttachments];
    setPendingAttachments([]);
    const finalContent = quotedText.trim()
      ? `> ${quotedText.trim().replace(/\n/g, '\n> ')}\n\n${trimmed}`
      : trimmed;
    setQuotedText('');
    onSendMessage(finalContent, atts, {
      study_mode: studyMode,
      canvas_mode: canvasMode,
      think_longer: thinkLonger,
    });
  };

  const applyPresetInline = async (preset: Preset) => {
    setActivePresetId(preset.id);
    setSysPromptDraft(preset.system_prompt);
    setTempDraft(preset.default_temperature);
    await onUpdateSessionParams({
      system_prompt: preset.system_prompt,
      temperature: preset.default_temperature,
    });
  };

  const allMessages: Message[] = streamingMessage
    ? [...visibleMessages, streamingMessage]
    : visibleMessages;
  const isEmpty = allMessages.length === 0;

  const activePreset = presets.find((p) => p.id === activePresetId);
  const ApprovalIcon = APPROVAL_META[approvalMode].icon;

  // Shared task composer
  const composerBox = (
    <div className="task-composer w-full max-w-[720px] mx-auto relative">
      {filteredSlash.length > 0 && (
        <div ref={commandsRef} className="command-list absolute left-0 bottom-full mb-2 w-72 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1.5 z-30">
          {filteredSlash.map((item, index) => (
            <button
              key={item.cmd}
              type="button"
              aria-pressed={index === slashIndex}
              onMouseEnter={() => setSlashIndex(index)}
              onClick={() => chooseCommand(item)}
              className="w-full flex items-center justify-between px-2.5 py-1.5 rounded-xl hover:bg-[var(--bg-surface)] text-xs text-left"
            >
              <span className="font-mono font-semibold">{item.cmd}</span>
              <span className="text-[var(--text-muted)]">{item.desc}</span>
            </button>
          ))}
        </div>
      )}

      <form
        onSubmit={handleSubmit}
        className="w-full bg-[var(--bg-main)] border border-[var(--border-strong)] focus-within:border-[var(--text-muted)] rounded-2xl px-3.5 pt-2.5 pb-2 shadow-[0_2px_12px_rgba(0,0,0,0.06)] transition"
      >
        {pendingAttachments.length > 0 && (
          <div className="flex flex-wrap gap-2 pb-2 mb-1.5 border-b border-[var(--border-subtle)]">
            {pendingAttachments.map((att) => (
              <div
                key={att.id}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-[var(--bg-surface)] text-xs"
              >
                {att.is_image ? (
                  <img src={att.url} alt={att.filename} className="w-6 h-6 rounded object-cover" />
                ) : (
                  <FileText className="w-3.5 h-3.5 text-[var(--text-muted)]" />
                )}
                <span className="max-w-[140px] truncate">{att.filename}</span>
                <button
                  type="button"
                  onClick={() => setPendingAttachments((prev) => prev.filter((x) => x.id !== att.id))}
                  className="text-[var(--text-muted)] hover:text-rose-500"
                >
                  <X className="w-3 h-3" />
                </button>
              </div>
            ))}
          </div>
        )}

        {quotedText && (
          <div className="mb-1.5 flex items-start justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-[var(--bg-surface)] text-xs text-[var(--text-secondary)]">
            <span className="line-clamp-2 italic">↳ “{quotedText}”</span>
            <button
              type="button"
              onClick={() => setQuotedText('')}
              className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0 mt-0.5"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <textarea
          ref={textareaRef}
          rows={1}
          value={input}
          onPaste={handlePaste}
          aria-label="输入任务"
          onChange={(e) => { setInput(e.target.value); setDismissed(false); setSlashIndex(0); }}
          onKeyDown={(e) => {
            if (e.nativeEvent.isComposing) return;
            if (filteredSlash.length) {
              if (e.key === 'Escape') { setDismissed(true); return; }
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault();
                const index = (slashIndex + (e.key === 'ArrowDown' ? 1 : -1) + filteredSlash.length) % filteredSlash.length;
                setSlashIndex(index);
                commandsRef.current?.children[index]?.scrollIntoView({block: 'nearest'});
                return;
              }
              if ((e.key === 'Enter' || e.key === 'Tab') && !e.shiftKey && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                chooseCommand(filteredSlash[slashIndex] || filteredSlash[0]);
                return;
              }
            }
            const requireCmd = settings.enter_behavior === 'cmd_enter';
            const shouldSend = requireCmd
              ? e.key === 'Enter' && (e.ctrlKey || e.metaKey)
              : e.key === 'Enter' && !e.shiftKey;
            if (shouldSend) {
              e.preventDefault();
              handleSubmit();
            }
          }}
          placeholder={isTemporaryChat ? '临时对话' : codex ? (isEmpty ? '描述任务，或输入 / 查看命令' : '继续提问或描述下一步任务') : '询问任何问题'}
          className="w-full bg-transparent px-1 py-1 text-[14.5px] leading-6 placeholder-[var(--text-muted)] focus:outline-none resize-none max-h-[180px]"
        />

        {/* Bottom Control Row matching Codex screenshot: [+ Ask for approval] ... [Model · High  Mic  ↑] */}
        <div className="composer-actions flex items-center justify-between gap-2 pt-1.5">
          {/* Left: + and Ask for approval */}
          <div className="flex items-center gap-1 flex-wrap">
            <input
              ref={fileInputRef}
              type="file"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files?.length) handleFiles(e.target.files);
                e.target.value = '';
              }}
            />

            <div className="relative" ref={plusMenuRef}>
              <button
                type="button"
                onClick={() => setPlusMenuOpen((v) => !v)}
                disabled={uploading}
                className="w-7 h-7 rounded-full flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
                title="添加文件与工具"
              >
                {uploading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className={`w-4 h-4 transition-transform ${plusMenuOpen ? 'rotate-45' : ''}`} />
                )}
              </button>

              {plusMenuOpen && (
                <div className="composer-tools absolute left-0 bottom-full mb-2 w-56 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1.5 z-30 text-xs">
                  <button
                    type="button"
                    onClick={() => {
                      setPlusMenuOpen(false);
                      fileInputRef.current?.click();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <UploadCloud className="w-4 h-4 text-[var(--text-secondary)]" />
                    <span>添加照片和文件</span>
                  </button>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      toggleTool('image_gen');
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <ImageIcon className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>生成图片</span>
                    </span>
                    {enabledTools.includes('image_gen') && (
                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setThinkLonger((v) => !v);
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Brain className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>深度思考</span>
                    </span>
                    {thinkLonger && <span className="w-2 h-2 rounded-full bg-sky-500" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      if (!deepResearchMode && !enabledTools.includes('web_search')) {
                        toggleTool('web_search');
                      }
                      setDeepResearchMode((v) => !v);
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <SearchCheck className="w-4 h-4 text-sky-500" />
                      <span>深度研究</span>
                    </span>
                    {deepResearchMode && <span className="w-2 h-2 rounded-full bg-sky-500" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleTool('web_search');
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Globe className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>联网搜索</span>
                    </span>
                    {enabledTools.includes('web_search') && (
                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setCanvasMode((v) => !v);
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <FileEdit className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>Canvas</span>
                    </span>
                    {canvasMode && <span className="w-2 h-2 rounded-full bg-sky-500" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setStudyMode((v) => !v);
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <BookOpen className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>学习与辅导</span>
                    </span>
                    {studyMode && <span className="w-2 h-2 rounded-full bg-sky-500" />}
                  </button>
                  <div className="my-1 border-t border-[var(--border-subtle)]" />
                  <button
                    type="button"
                    onClick={() => {
                      toggleTool('code_interpreter');
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Terminal className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>代码解释器</span>
                    </span>
                    {enabledTools.includes('code_interpreter') && (
                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                    )}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      toggleTool('plugins');
                      setPlusMenuOpen(false);
                    }}
                    className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <span className="flex items-center gap-2.5">
                      <Plug className="w-4 h-4 text-[var(--text-secondary)]" />
                      <span>MCP 与插件</span>
                    </span>
                    {enabledTools.includes('plugins') && (
                      <span className="w-2 h-2 rounded-full bg-sky-500" />
                    )}
                  </button>
                </div>
              )}
            </div>

            {/* Official ChatGPT Removable Blue Active-Mode Pills */}
            {studyMode && (
              <button
                type="button"
                onClick={() => setStudyMode(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 text-[#2563eb] text-[11.5px] font-medium hover:bg-sky-500/20 transition"
              >
                <BookOpen className="w-3 h-3" />
                <span>学习</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {canvasMode && (
              <button
                type="button"
                onClick={() => setCanvasMode(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 text-[#2563eb] text-[11.5px] font-medium hover:bg-sky-500/20 transition"
              >
                <FileEdit className="w-3 h-3" />
                <span>Canvas</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {thinkLonger && (
              <button
                type="button"
                onClick={() => setThinkLonger(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 text-[#2563eb] text-[11.5px] font-medium hover:bg-sky-500/20 transition"
              >
                <Brain className="w-3 h-3" />
                <span>思考</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {deepResearchMode && (
              <button
                type="button"
                onClick={() => setDeepResearchMode(false)}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 text-[#2563eb] text-[11.5px] font-medium hover:bg-sky-500/20 transition"
              >
                <SearchCheck className="w-3 h-3" />
                <span>深度研究</span>
                <X className="w-3 h-3" />
              </button>
            )}
            {enabledTools.includes('image_gen') && (
              <button
                type="button"
                onClick={() => toggleTool('image_gen')}
                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-sky-500/10 text-[#2563eb] text-[11.5px] font-medium hover:bg-sky-500/20 transition"
              >
                <ImageIcon className="w-3 h-3" />
                <span>图片</span>
                <X className="w-3 h-3" />
              </button>
            )}

            {/* Approval Mode Selector ("Ask for approval") */}
            <div className="relative" ref={approvalMenuRef}>
              <button
                type="button"
                onClick={() => setApprovalMenuOpen((v) => !v)}
                className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
                aria-label={APPROVAL_META[approvalMode].label} title="工具执行审批策略"
              >
                <ApprovalIcon className="w-3.5 h-3.5" />
                <span>{APPROVAL_META[approvalMode].label}</span>
              </button>

              {approvalMenuOpen && (
                <div className="approval-options absolute left-0 bottom-full mb-2 w-60 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1.5 z-30 text-xs">
                  {(['ask', 'auto', 'read_only'] as ApprovalMode[]).map((mode) => {
                    const MIcon = APPROVAL_META[mode].icon;
                    return (
                      <button
                        key={mode}
                        type="button"
                        onClick={() => {
                          setApprovalMode(mode);
                          setApprovalMenuOpen(false);
                        }}
                        className={`w-full flex items-start gap-2.5 px-2.5 py-2 rounded-xl text-left transition ${
                          approvalMode === mode ? 'bg-[var(--bg-surface)]' : 'hover:bg-[var(--bg-surface)]/60'
                        }`}
                      >
                        <MIcon className="w-3.5 h-3.5 mt-0.5 shrink-0" />
                        <div>
                          <div className="font-medium">{APPROVAL_META[mode].label}</div>
                          <div className="text-[10px] text-[var(--text-muted)]">
                            {APPROVAL_META[mode].desc}
                          </div>
                        </div>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Minimal active-only tool chips (avoid duplicating image_gen pill) */}
            {enabledTools
              .filter((key) => key !== 'image_gen')
              .map((key) => (
              <button
                key={key}
                type="button"
                onClick={() => toggleTool(key)}
                className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] text-sky-600 dark:text-sky-400 bg-sky-500/10 hover:bg-sky-500/20"
              >
                <span>{key === 'web_search' ? '搜索' : key === 'code_interpreter' ? '代码' : '插件'}</span>
                <X className="w-2.5 h-2.5" />
              </button>
            ))}
          </div>

          {/* Right: Model + Effort, Mic, Send */}
          <div className="flex items-center gap-1.5 shrink-0">
            <div className="model-tools flex items-center gap-1 text-xs text-[var(--text-muted)]">
              <ModelSelector
                compact
                providers={providers}
                providerId={activeSession?.provider_id ?? null}
                model={activeSession?.model ?? null}
                onChange={onSelectModel}
                onOpenProviders={() => setActiveModal('providers')}
              />
              <select aria-label="推理强度" title="推理强度" value={reasoningEffort}
                onChange={e => setReasoningEffort(e.target.value as ReasoningEffort)}
                className="effort-select">
                <option value="low">低</option><option value="medium">中</option><option value="high">高</option>
              </select>
            </div>

            <button
              type="button"
              onClick={handleVoiceInput}
              className={`p-1.5 rounded-full transition ${
                listening
                  ? 'bg-rose-500 text-white animate-pulse'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
              }`}
              title="语音输入"
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>

            {isStreaming ? (
              <button
                type="button"
                onClick={onStopStreaming}
                className="w-8 h-8 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] flex items-center justify-center transition"
                title="停止生成"
              >
                <Square className="w-3 h-3 fill-current" />
              </button>
            ) : (
              <button
                type="submit"
                disabled={binding || uploading || (!input.trim() && pendingAttachments.length === 0)}
                className="w-8 h-8 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-25 flex items-center justify-center transition"
                title="发送"
              >
                <ArrowUp className="w-4 h-4 stroke-[2.25]" />
              </button>
            )}
          </div>
        </div>
      </form>
      {codex && (
        <CodexWorkspace key={activeSession?.id} git={git}
          canChoose={!!activeSession && isEmpty && !activeSession.messages.length && !binding && !isTemporaryChat}
          onChoose={onChooseProject} onCreate={onCreateProject}
          isUsingCodexSdk={isUsingCodexSdk}
          hasCodexSdkProvider={hasCodexSdkProvider}
          onEnableCodexSdk={onEnableCodexSdk}
          onCommands={() => input ? textareaRef.current?.focus() : draft('/')} showCommands={!input} />
      )}
    </div>
  );

  return (
    <main
      onDragEnter={(e) => {
        if (e.dataTransfer.types.includes('Files')) setDraggingOver(true);
      }}
      onDragOver={(e) => e.preventDefault()}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setDraggingOver(false);
      }}
      onDrop={(e) => {
        e.preventDefault();
        setDraggingOver(false);
        if (e.dataTransfer.files?.length) handleFiles(e.dataTransfer.files);
      }}
      className="chat-split relative flex-1 flex min-w-0 min-h-0 overflow-hidden bg-[var(--bg-main)]"
    >
      <div className="chat-thread flex-1 flex flex-col min-w-0 h-full relative">
      {draggingOver && (
        <div
          onDragLeave={() => setDraggingOver(false)}
          className="absolute inset-0 z-40 bg-sky-500/10 backdrop-blur-sm border-2 border-dashed border-sky-400 m-3 rounded-2xl flex flex-col items-center justify-center gap-2 pointer-events-none"
        >
          <UploadCloud className="w-10 h-10 text-sky-500" />
          <p className="text-sm font-medium">松开即可上传图片或文档</p>
        </div>
      )}

      {/* Minimal Codex Top Bar (40px) */}
      <header className="chat-topbar h-10 shrink-0 px-3.5 flex items-center justify-between gap-3">
        <div className="flex items-center gap-1.5 min-w-0">
          {!sidebarOpen && (
            <>
              <button
                type="button"
                title="打开侧边栏"
                onClick={() => setSidebarOpen(true)}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              >
                <PanelLeftOpen className="w-4 h-4" />
              </button>
              <button
                type="button"
                title="新建对话"
                onClick={onCreateSession}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              >
                <SquarePen className="w-4 h-4" />
              </button>
            </>
          )}

          {(onGoBack || onGoForward) && (
            <div className="hidden sm:flex items-center gap-0.5 mr-0.5">
              <button
                type="button"
                disabled={!canGoBack}
                onClick={onGoBack}
                className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-25 transition"
                title="后退到上一个会话"
              >
                <ChevronLeft className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                disabled={!canGoForward}
                onClick={onGoForward}
                className="p-1 rounded-md text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] disabled:opacity-25 transition"
                title="前进到下一个会话"
              >
                <ChevronRight className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => {
              setMoreActionsOpen(false);
              setParamsOpen((v) => !v);
            }}
            className="inline-flex items-center gap-1 text-sm font-medium truncate hover:bg-[var(--bg-surface)] px-2 py-1 rounded-lg transition"
          >
            <span className="truncate max-w-[320px] text-[13px]">{activeSession?.title || '新对话'}</span>
            <ChevronDown className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
          </button>

          {currentProject && (
            <span className="thread-project hidden md:inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] bg-[var(--bg-surface)] text-[var(--text-secondary)]">
              <FolderKanban className="w-3 h-3" />
              {currentProject.name}
            </span>
          )}
        </div>

        <div className="flex items-center gap-1">
          {!isEmpty && activeSession && (
            <a
              href={`/api/sessions/${activeSession.id}/export?format=markdown`}
              download
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full text-[13px] font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
              title="分享 / 导出 Markdown"
            >
              <Share className="w-3.5 h-3.5" />
              <span>导出</span>
            </a>
          )}

          <div className="relative" ref={moreActionsRef}>
            <button
              type="button"
              onClick={() => setMoreActionsOpen((v) => !v)}
              className={`p-1.5 rounded-full transition ${
                moreActionsOpen
                  ? 'bg-[var(--bg-surface)] text-[var(--text-primary)]'
                  : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
              }`}
              title="更多选项"
            >
              <MoreHorizontal className="w-4 h-4" />
            </button>

            {moreActionsOpen && (
              <div className="absolute right-0 top-full mt-1.5 w-48 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-1.5 z-30 text-xs">
                {codex && activeSession && (
                  <button
                    type="button"
                    aria-pressed={goalsOpen}
                    onClick={() => {
                      setMoreActionsOpen(false);
                      setGoalsOpen(v => !v);
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <ListChecks size={15} />
                    任务清单
                  </button>
                )}
                {activeSession && !isEmpty && onForkSession && (
                  <button
                    type="button"
                    onClick={() => {
                      setMoreActionsOpen(false);
                      onForkSession();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left"
                  >
                    <GitFork className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>Fork 为新分支</span>
                  </button>
                )}
                {activeSession && !isEmpty && (
                  <button
                    type="button"
                    disabled={compacting}
                    onClick={() => {
                      setMoreActionsOpen(false);
                      handleCompactSession();
                    }}
                    className="w-full flex items-center gap-2.5 px-2.5 py-2 rounded-xl hover:bg-[var(--bg-surface)] text-left disabled:opacity-40"
                  >
                    <Minimize2 className="w-3.5 h-3.5 text-[var(--text-secondary)]" />
                    <span>压缩上下文 (/compact)</span>
                  </button>
                )}
                {isEmpty && (
                  <div className="px-2.5 py-1.5 text-[11px] text-[var(--text-muted)]">
                    开始对话后可用更多操作
                  </div>
                )}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => setSummaryCardOpen(!summaryCardOpen)}
            className={`p-1.5 rounded-full border transition ${
              summaryCardOpen
                ? 'border-[var(--border-subtle)] bg-[var(--bg-surface)]/80 text-[var(--text-primary)]'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]'
            }`}
            title="切换摘要卡片 (定时任务 / 更改 / 输出内容 / 来源)"
          >
            <SlidersHorizontal className="w-3.5 h-3.5" />
          </button>

          {(!rightRailOpen || rightTabs.length === 0) && (
            <button
              type="button"
              onClick={toggleRightPanel}
              className="p-1.5 rounded-full transition text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              title="打开右侧栏 (Ctrl+Shift+B)"
            >
              <PanelRight className="w-4 h-4" />
            </button>
          )}
        </div>
      </header>

      {/* Session Params Popover */}
      {paramsOpen && activeSession && (
        <div
          ref={paramsRef}
          className="absolute right-4 top-12 z-30 w-[360px] max-w-[calc(100vw-2rem)] rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-xl p-4 space-y-3"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold">会话角色与参数</span>
            <button type="button" onClick={() => setParamsOpen(false)} className="text-[var(--text-muted)]">
              <X className="w-4 h-4" />
            </button>
          </div>
          {presets.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {presets.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPresetInline(p)}
                  className={`px-2.5 py-1 rounded-full text-xs ${
                    activePresetId === p.id
                      ? 'bg-[var(--accent-bg)] text-[var(--accent-fg)]'
                      : 'bg-[var(--bg-surface)]'
                  }`}
                >
                  {p.name}
                </button>
              ))}
            </div>
          )}
          <textarea
            rows={3}
            value={sysPromptDraft}
            onChange={(e) => setSysPromptDraft(e.target.value)}
            placeholder="System Prompt..."
            className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] text-xs focus:outline-none resize-y"
          />
          <div className="flex items-center justify-between text-xs text-[var(--text-secondary)]">
            <span>Temperature</span>
            <span className="font-mono">{tempDraft.toFixed(1)}</span>
          </div>
          <input
            type="range"
            min={0}
            max={2}
            step={0.1}
            value={tempDraft}
            onChange={(e) => setTempDraft(parseFloat(e.target.value))}
            className="w-full"
          />
          <div className="flex justify-end gap-2">
            <button type="button" onClick={() => setParamsOpen(false)} className="px-3 py-1 text-xs text-[var(--text-muted)]">
              取消
            </button>
            <button
              type="button"
              onClick={async () => {
                await onUpdateSessionParams({ system_prompt: sysPromptDraft, temperature: tempDraft });
                setParamsOpen(false);
              }}
              className="px-4 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
            >
              应用
            </button>
          </div>
        </div>
      )}

      {compactNotice && (
        <div className="max-w-[720px] w-full mx-auto px-4 mt-1">
          <div className="px-3.5 py-1.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-emerald-600 text-xs flex items-center justify-between">
            <span>{compactNotice}</span>
            <button type="button" onClick={() => setCompactNotice(null)}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {goalsOpen && activeSession && (
        <div className="max-w-[700px] w-full mx-auto px-4 mt-1">
          <div className="rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-sidebar)] p-3 space-y-2 text-xs">
            <div className="flex items-center justify-between">
              <span className="font-medium text-[var(--text-secondary)]">
                任务清单 ({(activeSession.goals || []).filter((g) => g.status === 'done').length}/
                {(activeSession.goals || []).length})
              </span>
              <button
                type="button"
                onClick={() => setGoalsOpen(false)}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <div className="space-y-1">
              {(activeSession.goals || []).map((g) => (
                <div key={g.id} className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextStatus: GoalItem['status'] =
                        g.status === 'done' ? 'pending' : 'done';
                      handleSaveGoals(
                        (activeSession.goals || []).map((item) =>
                          item.id === g.id ? { ...item, status: nextStatus } : item
                        )
                      );
                    }}
                    className="flex items-center gap-1.5 text-left flex-1 min-w-0"
                  >
                    {g.status === 'done' ? (
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-500 shrink-0" />
                    ) : (
                      <Circle className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                    )}
                    <span className={`truncate ${g.status === 'done' ? 'line-through opacity-50' : ''}`}>
                      {g.title}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      handleSaveGoals((activeSession.goals || []).filter((item) => item.id !== g.id))
                    }
                    className="text-[var(--text-muted)] hover:text-rose-500"
                  >
                    <X className="w-3 h-3" />
                  </button>
                </div>
              ))}
            </div>
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!newGoalTitle.trim()) return;
                handleSaveGoals([
                  ...(activeSession.goals || []),
                  { id: `g-${Date.now().toString(36)}`, title: newGoalTitle.trim(), status: 'pending' },
                ]);
                setNewGoalTitle('');
              }}
              className="flex gap-1.5 pt-1"
            >
              <input
                type="text"
                value={newGoalTitle}
                onChange={(e) => setNewGoalTitle(e.target.value)}
                placeholder="添加目标步骤..."
                className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs focus:outline-none"
              />
              <button
                type="submit"
                disabled={!newGoalTitle.trim()}
                className="px-2.5 py-1 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-30 text-[11px] font-medium"
              >
                添加
              </button>
            </form>
          </div>
        </div>
      )}

        <div className="flex-1 flex flex-col min-w-0 min-h-0 overflow-hidden relative">
      {summaryCard}
      {error && (
        <div className="max-w-[720px] w-full mx-auto px-4 mt-1">
          <div className="px-3.5 py-2 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-500 text-xs flex items-center justify-between gap-2">
            <span className="flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              {error}
            </span>
            <button type="button" onClick={onClearError}>
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Main Content */}
      {isEmpty ? (
        <div className="task-home flex-1 flex flex-col items-center justify-center px-4 pb-16">
          <div className="w-full max-w-[720px] flex flex-col items-center">
            {codex && !activePreset && <svg className="task-mark" viewBox="0 0 48 44" fill="none" stroke="currentColor" strokeWidth="3.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M15 37C8 37 3 32 3 25c0-5 3-10 8-12C14 6 21 3 28 6c5 1 8 5 9 9 5 1 8 5 8 11 0 6-5 11-11 11H15Z"/>
              <path d="m15 17 6 6-6 6m10-1h7" />
            </svg>}
            <h1 className="text-2xl sm:text-[28px] font-semibold tracking-tight mb-2 text-center">
              {activePreset ? activePreset.name : codex ? '今天想构建什么？' : '有什么我可以帮你的？'}
            </h1>
            {activePreset && (
              <div className="mb-5 flex flex-col items-center gap-2 text-center">
                {activePreset.description && (
                  <p className="text-xs text-[var(--text-muted)] max-w-md">{activePreset.description}</p>
                )}
                <button
                  type="button"
                  onClick={() => setActivePresetId(null)}
                  className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="w-3 h-3" />
                  退出角色预设
                </button>
              </div>
            )}
            {composerBox}
            {codex && !activePreset && !input && !pendingAttachments.length && <TaskIdeas onChoose={draft} />}
            {activePreset?.starter_prompts && activePreset.starter_prompts.length > 0 && (
              <div className="mt-4 w-full grid grid-cols-1 sm:grid-cols-2 gap-2">
                {activePreset.starter_prompts.slice(0, 4).map((sp) => (
                  <button
                    key={sp}
                    type="button"
                    onClick={() => onSendMessage(sp, [])}
                    className="px-3.5 py-2.5 rounded-xl border border-[var(--border-subtle)] bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] text-left text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                  >
                    {sp}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          <div
            ref={scrollContainerRef}
            onScroll={handleThreadScroll}
            onMouseUp={() => {
              const sel = window.getSelection();
              const text = sel?.toString().trim() || '';
              if (text.length >= 4 && sel && sel.rangeCount > 0) {
                const rect = sel.getRangeAt(0).getBoundingClientRect();
                if (rect.width > 0 && rect.height > 0) {
                  setSelectionPopup({
                    text: text.slice(0, 600),
                    x: rect.left + rect.width / 2,
                    y: Math.max(56, rect.top - 40),
                  });
                  return;
                }
              }
              setSelectionPopup(null);
            }}
            className="flex-1 overflow-y-auto px-5 py-6 relative"
          >
            {/* Official ChatGPT Floating "Ask ChatGPT" Quote-Reply Button on Text Selection */}
            {selectionPopup && (
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => {
                  setQuotedText(selectionPopup.text);
                  setSelectionPopup(null);
                  window.getSelection()?.removeAllRanges();
                  textareaRef.current?.focus();
                }}
                style={{ left: `${selectionPopup.x}px`, top: `${selectionPopup.y}px` }}
                className="fixed -translate-x-1/2 z-40 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-lg text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
              >
                <span>“</span>
                <span>Ask ChatGPT</span>
              </button>
            )}
            {/* Codex-style Vertical Turn Minimap Rail on Left Edge */}
            {allMessages.length >= 2 && (
              <div
                className={`hidden lg:flex fixed ${
                  sidebarOpen ? 'left-[236px]' : 'left-3'
                } top-1/2 -translate-y-1/2 flex-col gap-1.5 z-10 py-2 px-1 transition-all`}
              >
                {allMessages.slice(-24).map((m) => (
                  <button
                    key={`tick-${m.id}`}
                    type="button"
                    title={`${m.role === 'user' ? '你' : 'Codex'}: ${(m.content || '').slice(0, 60)}`}
                    onClick={() => {
                      document.getElementById(`msg-${m.id}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
                    }}
                    className={`rounded-full transition-all hover:scale-x-150 ${
                      m.role === 'user'
                        ? 'w-2.5 h-[2.5px] bg-zinc-400 hover:bg-zinc-700'
                        : 'w-1.5 h-[2px] bg-zinc-300 hover:bg-zinc-600'
                    }`}
                  />
                ))}
              </div>
            )}

            <div className="max-w-[700px] mx-auto space-y-6 pb-8">
              {allMessages.map((msg) => (
                <MessageItem
                  key={msg.id}
                  message={msg}
                  projectId={activeSession?.project_id || null}
                  providers={providers}
                  branchInfo={branchInfoMap[msg.id]}
                  isStreaming={streamingMessage?.id === msg.id}
                  disabled={isStreaming}
                  onSwitchBranch={onSwitchBranch}
                  onEditResend={onEditResend}
                  onRegenerate={onRegenerate}
                  onOpenCanvas={setCanvasArtifact}
                  onOpenSources={onOpenSources}
                  onOpenUrl={onOpenUrl}
                  onConfirmTool={onConfirmTool}
                  onBranchFromMessage={onBranchFromMessage}
                />
              ))}
              {/* Official ChatGPT Follow-up Suggestion Chips & Continue Generating */}
              {!isStreaming && allMessages.length > 0 && (() => {
                const last = allMessages[allMessages.length - 1];
                if (last.role !== 'assistant' || !last.content) return null;
                const showFollowups = settings.follow_up_suggestions !== false;
                const hasCode = last.content.includes('```');
                const chips = hasCode
                  ? ['解释这段代码的关键逻辑', '补充边界条件与单元测试', '优化性能与可读性']
                  : ['举一个具体实际例子', '把核心结论总结成 3 条要点', '进一步展开详细步骤'];
                return (
                  <div className="pt-2 flex flex-wrap items-center gap-1.5">
                    {last.content.length > 500 && (
                      <button
                        type="button"
                        onClick={() => onSendMessage('请接着上面的内容继续生成，不要重复已写部分。', [])}
                        className="px-3 py-1 rounded-full border border-[var(--border-strong)] bg-[var(--bg-main)] hover:bg-[var(--bg-surface)] text-xs font-medium transition"
                      >
                        Continue generating
                      </button>
                    )}
                    {showFollowups &&
                      chips.map((chip) => (
                        <button
                          key={chip}
                          type="button"
                          onClick={() => onSendMessage(chip, [])}
                          className="px-3 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
                        >
                          {chip}
                        </button>
                      ))}
                  </div>
                );
              })()}
              <div ref={bottomRef} />
            </div>
          </div>

          {showScrollBottom && (
            <button
              type="button"
              onClick={() => {
                autoScrollRef.current = true;
                bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
              }}
              className="absolute bottom-28 left-1/2 -translate-x-1/2 z-20 p-2 rounded-full bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-md hover:bg-[var(--bg-surface)] transition"
              title="回到底部"
            >
              <ArrowDown className="w-4 h-4" />
            </button>
          )}

          {/* Codex Floating Action Banner above Composer when HITL approval is pending */}
          {(() => {
            const pendingConfirm = (streamingMessage?.tool_calls || []).find(
              (tc) => tc.pending && tc.requires_confirmation
            );
            if (!pendingConfirm) return null;
            return (
              <div className="w-full max-w-[720px] mx-auto px-4 pb-2">
                <div className="rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] shadow-[0_2px_10px_rgba(0,0,0,0.04)] px-4 py-2.5 flex items-center justify-between gap-3 text-xs">
                  <div className="flex items-center gap-2 min-w-0">
                    <ShieldCheck className="w-4 h-4 text-amber-500 shrink-0" />
                    <span className="truncate font-medium">
                      Approval required to run <code className="font-mono">{pendingConfirm.name}</code>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => onConfirmTool(pendingConfirm.call_id, false)}
                      className="px-3 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs font-medium"
                    >
                      拒绝
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfirmTool(pendingConfirm.call_id, true)}
                      className="px-3.5 py-1 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold"
                    >
                      Continue
                    </button>
                  </div>
                </div>
              </div>
            );
          })()}

          <div className="shrink-0 px-4 pb-4 pt-1 bg-[var(--bg-main)]">{composerBox}</div>
        </>
      )}
        </div>
      </div>
      {rightPanel?.(text => {
        setInput(prev => (prev ? prev + '\n' : '') + text);
        textareaRef.current?.focus();
      })}
    </main>
  );
};
