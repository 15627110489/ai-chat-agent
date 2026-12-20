import React, { useEffect, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Bell,
  Bot,
  Brain,
  Check,
  Clock,
  Database,
  Download,
  Eye,
  GitBranch,
  HardDrive,
  Keyboard,
  Palette,
  Play,
  Plug,
  RotateCcw,
  Search,
  Server,
  Settings2,
  Shield,
  Sparkles,
  Trash2,
  Upload,
  User,
  Volume2,
  Webhook,
  Wrench,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore, type AccentColor, type ApprovalMode } from '../store/useAppStore';
import type { Automation, HookConfig, SessionSummary, UsageStats } from '../types';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

type TabKey =
  | 'general'
  | 'appearance'
  | 'notifications'
  | 'voice'
  | 'shortcuts'
  | 'accessibility'
  | 'configuration'
  | 'providers'
  | 'git'
  | 'code_review'
  | 'hooks'
  | 'skills'
  | 'plugins'
  | 'mcp'
  | 'personalization'
  | 'account'
  | 'usage'
  | 'data_controls'
  | 'archived_chats'
  | 'storage'
  | 'security';

interface NavGroup {
  heading: string;
  items: { key: TabKey; label: string; icon: React.ComponentType<{ className?: string }> }[];
}

const NAV_GROUPS: NavGroup[] = [
  {
    heading: 'App',
    items: [
      { key: 'general', label: 'General', icon: Settings2 },
      { key: 'appearance', label: 'Appearance', icon: Palette },
      { key: 'notifications', label: 'Notifications', icon: Bell },
      { key: 'voice', label: 'Voice', icon: Volume2 },
      { key: 'shortcuts', label: 'Keyboard shortcuts', icon: Keyboard },
      { key: 'accessibility', label: 'Accessibility', icon: Eye },
    ],
  },
  {
    heading: 'Coding',
    items: [
      { key: 'configuration', label: 'Configuration', icon: Wrench },
      { key: 'providers', label: 'Model Providers', icon: Server },
      { key: 'git', label: 'Git', icon: GitBranch },
      { key: 'code_review', label: 'Code Review', icon: Bot },
      { key: 'hooks', label: 'Hooks', icon: Webhook },
      { key: 'skills', label: 'Skills', icon: Sparkles },
    ],
  },
  {
    heading: 'Integrations',
    items: [
      { key: 'plugins', label: 'Plugins', icon: Plug },
      { key: 'mcp', label: 'MCP servers', icon: Database },
    ],
  },
  {
    heading: 'Profile',
    items: [
      { key: 'personalization', label: 'Personalization', icon: Brain },
    ],
  },
  {
    heading: 'Account',
    items: [
      { key: 'account', label: 'Account', icon: User },
      { key: 'usage', label: 'Usage & billing', icon: Clock },
    ],
  },
  {
    heading: 'Data & Privacy',
    items: [
      { key: 'data_controls', label: 'Data controls', icon: Database },
      { key: 'archived_chats', label: 'Archived chats', icon: Archive },
      { key: 'storage', label: 'Device storage', icon: HardDrive },
      { key: 'security', label: 'Security', icon: Shield },
    ],
  },
];

const ACCENT_OPTIONS: { key: AccentColor; label: string; dot: string }[] = [
  { key: 'default', label: 'Default', dot: 'bg-zinc-900 dark:bg-zinc-100' },
  { key: 'blue', label: 'Blue', dot: 'bg-blue-600' },
  { key: 'green', label: 'Green', dot: 'bg-emerald-600' },
  { key: 'yellow', label: 'Yellow', dot: 'bg-amber-500' },
  { key: 'pink', label: 'Pink', dot: 'bg-pink-600' },
  { key: 'orange', label: 'Orange', dot: 'bg-orange-600' },
];

const Toggle: React.FC<{ checked: boolean; onChange: (next: boolean) => void }> = ({
  checked,
  onChange,
}) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    onClick={() => onChange(!checked)}
    className={`relative inline-flex h-5 w-9 shrink-0 rounded-full transition-colors ${
      checked ? 'bg-[#2563eb]' : 'bg-zinc-300 dark:bg-zinc-600'
    }`}
  >
    <span
      className={`inline-block h-4 w-4 rounded-full bg-white shadow transform transition-transform mt-0.5 ${
        checked ? 'translate-x-4' : 'translate-x-0.5'
      }`}
    />
  </button>
);

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({ isOpen, onClose }) => {
  const {
    theme,
    setTheme,
    accentColor,
    setAccentColor,
    settings,
    providers,
    memories,
    plugins,
    approvalMode,
    setApprovalMode,
    setActiveModal,
    refreshSettings,
    refreshSessions,
    refreshMemories,
    refreshPlugins,
  } = useAppStore();

  const [activeTab, setActiveTab] = useState<TabKey>('general');
  const [navSearch, setNavSearch] = useState('');
  const [notice, setNotice] = useState<string | null>(null);

  const [stats, setStats] = useState<UsageStats | null>(null);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [archivedList, setArchivedList] = useState<SessionSummary[]>([]);
  const [archivedQuery, setArchivedQuery] = useState('');
  const [storageInfo, setStorageInfo] = useState<{
    db_bytes: number;
    uploads_bytes: number;
    sandboxes_bytes: number;
    total_bytes: number;
    total_sessions: number;
    archived_count: number;
  } | null>(null);

  // AGENTS.md inline editor
  const [agentsMdPath, setAgentsMdPath] = useState('');
  const [agentsMdDraft, setAgentsMdDraft] = useState('');
  const [savingAgents, setSavingAgents] = useState(false);

  // Voice & dict list
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceDictInput, setVoiceDictInput] = useState('');

  // Hooks
  const [hooks, setHooks] = useState<HookConfig[]>([]);
  const [newHookEvent, setNewHookEvent] = useState<HookConfig['event']>('PostToolUse');
  const [newHookMatcher, setNewHookMatcher] = useState('');
  const [newHookCmd, setNewHookCmd] = useState('');

  // Personalization drafts
  const [nickname, setNickname] = useState('');
  const [occupation, setOccupation] = useState('');
  const [aboutUser, setAboutUser] = useState('');
  const [responseStyle, setResponseStyle] = useState('');
  const [pDirty, setPDirty] = useState(false);

  // Git drafts
  const [branchPrefix, setBranchPrefix] = useState('codex/');
  const [commitInstr, setCommitInstr] = useState('');
  const [prInstr, setPrInstr] = useState('');
  const [reviewInstr, setReviewInstr] = useState('');

  useEffect(() => {
    if (!isOpen) return;
    setNotice(null);
    setPDirty(false);
    api.getUsageStats().then(setStats).catch(() => {});
    api.listAutomations().then(setAutomations).catch(() => {});
    api.listHooks().then((r) => setHooks(r.hooks || [])).catch(() => {});
    api.getStorageSummary().then(setStorageInfo).catch(() => {});
    api
      .listSessions(true)
      .then((all) => setArchivedList(all.filter((s) => s.is_archived)))
      .catch(() => {});
    api
      .getWorkspaceAgentsMd()
      .then((res) => {
        setAgentsMdPath(res.path);
        setAgentsMdDraft(res.content);
      })
      .catch(() => {});

    setNickname(typeof settings.personalization_nickname === 'string' ? settings.personalization_nickname : '');
    setOccupation(typeof settings.personalization_occupation === 'string' ? settings.personalization_occupation : '');
    setAboutUser(typeof settings.custom_instructions_about === 'string' ? settings.custom_instructions_about : '');
    setResponseStyle(typeof settings.custom_instructions_response === 'string' ? settings.custom_instructions_response : '');
    setBranchPrefix(typeof settings.git_branch_prefix === 'string' ? settings.git_branch_prefix : 'codex/');
    setCommitInstr(typeof settings.git_commit_instructions === 'string' ? settings.git_commit_instructions : '');
    setPrInstr(typeof settings.git_pr_instructions === 'string' ? settings.git_pr_instructions : '');
    setReviewInstr(typeof settings.code_review_instructions === 'string' ? settings.code_review_instructions : '');

    if ('speechSynthesis' in window) {
      setVoices(window.speechSynthesis.getVoices());
    }
  }, [isOpen, settings.personalization_nickname, settings.personalization_occupation]);

  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const toast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 2400);
  };

  const patch = async (data: Record<string, unknown>, msg = '已保存') => {
    await api.updateSettings(data);
    await refreshSettings();
    toast(msg);
  };

  const voiceDict: string[] = Array.isArray(settings.voice_dictionary)
    ? (settings.voice_dictionary as string[])
    : [];

  const handleExport = async () => {
    const data = await api.exportWorkspace();
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ai-chat-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    toast('已导出完整备份（含对话记录）');
  };

  const handleImport = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const f = e.target.files?.[0];
    if (!f) return;
    try {
      const parsed = JSON.parse(await f.text());
      const res = await api.importWorkspace(parsed);
      await Promise.all([refreshMemories(), refreshPlugins()]);
      toast(`已导入 ${Object.values(res).reduce((a, b) => a + b, 0)} 条配置`);
    } catch {
      toast('导入失败：JSON 格式无效');
    } finally {
      e.target.value = '';
    }
  };

  const handleAddHook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newHookCmd.trim()) return;
    const next: HookConfig[] = [
      ...hooks,
      {
        id: `hk-${Date.now().toString(36)}`,
        name: `${newHookEvent} Hook`,
        event: newHookEvent,
        matcher: newHookMatcher.trim() || '*',
        command: newHookCmd.trim(),
        enabled: true,
        timeout_sec: 10,
      },
    ];
    await api.saveHooks(next);
    setHooks(next);
    setNewHookCmd('');
    setNewHookMatcher('');
    toast('已添加 Hook');
  };

  const handleUnarchive = async (s: SessionSummary) => {
    await api.updateSession(s.id, { is_archived: false });
    setArchivedList((prev) => prev.filter((x) => x.id !== s.id));
    await refreshSessions();
    toast(`已恢复「${s.title}」`);
  };

  const handleDeleteArchived = async (s: SessionSummary) => {
    if (!window.confirm(`确认永久删除归档对话「${s.title}」？`)) return;
    await api.deleteSession(s.id);
    setArchivedList((prev) => prev.filter((x) => x.id !== s.id));
    await refreshSessions();
    toast('已删除');
  };

  const filteredGroups = NAV_GROUPS.map((g) => ({
    ...g,
    items: g.items.filter(
      (item) =>
        !navSearch.trim() ||
        item.label.toLowerCase().includes(navSearch.toLowerCase()) ||
        g.heading.toLowerCase().includes(navSearch.toLowerCase())
    ),
  })).filter((g) => g.items.length > 0);

  const activeTitle =
    NAV_GROUPS.flatMap((g) => g.items).find((i) => i.key === activeTab)?.label || 'Settings';

  return (
    <div className="fixed inset-0 z-50 bg-[var(--bg-main)] flex overflow-hidden text-[var(--text-primary)]">
      {/* Left Navigation Rail (ChatGPT.exe 26.1215 Full-Screen Settings) */}
      <aside className="w-[248px] shrink-0 bg-[var(--bg-sidebar)] border-r border-[var(--border-subtle)] flex flex-col p-3 gap-2.5 overflow-y-auto">
        <button
          type="button"
          onClick={onClose}
          className="flex items-center gap-2 px-2.5 py-1.5 rounded-lg text-xs font-medium text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>Back to app</span>
        </button>

        <div className="relative">
          <Search className="w-3.5 h-3.5 text-[var(--text-muted)] absolute left-2.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={navSearch}
            onChange={(e) => setNavSearch(e.target.value)}
            placeholder="Search settings"
            className="w-full pl-8 pr-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs focus:outline-none focus:border-[var(--border-strong)]"
          />
        </div>

        <nav className="flex-1 space-y-4 pt-1">
          {filteredGroups.map((group) => (
            <div key={group.heading} className="space-y-0.5">
              <div className="px-2.5 pb-1 text-[10.5px] font-semibold text-[var(--text-muted)] uppercase tracking-wider">
                {group.heading}
              </div>
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = activeTab === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => setActiveTab(item.key)}
                    className={`w-full flex items-center gap-2.5 px-2.5 py-1.5 rounded-lg text-[12.5px] transition text-left ${
                      active
                        ? 'bg-[var(--bg-surface)] text-[var(--text-primary)] font-medium'
                        : 'text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]/60'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </button>
                );
              })}
            </div>
          ))}
        </nav>
      </aside>

      {/* Main Settings Content */}
      <div className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <header className="h-14 shrink-0 px-8 border-b border-[var(--border-subtle)] flex items-center justify-between">
          <h1 className="text-lg font-semibold tracking-tight">{activeTitle}</h1>
          {notice && (
            <span className="inline-flex items-center gap-1 px-3 py-1 rounded-full bg-emerald-500/10 text-emerald-600 text-xs font-medium">
              <Check className="w-3.5 h-3.5" />
              {notice}
            </span>
          )}
        </header>

        <div className="flex-1 overflow-y-auto px-8 py-6">
          <div className="max-w-2xl space-y-1 text-[13px]">
            {activeTab === 'general' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Language</div>
                    <div className="text-xs text-[var(--text-muted)]">应用显示语言</div>
                  </div>
                  <select
                    value={typeof settings.language === 'string' ? settings.language : 'zh-CN'}
                    onChange={(e) => patch({ language: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                  >
                    <option value="zh-CN">简体中文</option>
                    <option value="en-US">English</option>
                  </select>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Send shortcut</div>
                    <div className="text-xs text-[var(--text-muted)]">选择按 Enter 或 Ctrl+Enter 发送消息</div>
                  </div>
                  <select
                    value={typeof settings.enter_behavior === 'string' ? settings.enter_behavior : 'enter'}
                    onChange={(e) => patch({ enter_behavior: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                  >
                    <option value="enter">Enter sends</option>
                    <option value="cmd_enter">Ctrl/Cmd + Enter sends</option>
                  </select>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Show follow-up suggestions</div>
                    <div className="text-xs text-[var(--text-muted)]">在助手回复下方显示追问建议</div>
                  </div>
                  <Toggle
                    checked={settings.follow_up_suggestions !== false}
                    onChange={(next) => patch({ follow_up_suggestions: next })}
                  />
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Archive all chats</div>
                    <div className="text-xs text-[var(--text-muted)]">将所有当前会话移入归档</div>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      if (!window.confirm('确定将所有当前对话归档？')) return;
                      const res = await api.archiveAllSessions();
                      await refreshSessions();
                      toast(`已归档 ${res.archived} 条对话`);
                    }}
                    className="px-3.5 py-1.5 rounded-full border border-[var(--border-strong)] hover:bg-[var(--bg-surface)] text-xs font-medium"
                  >
                    Archive all
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'appearance' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span>Color mode</span>
                  <div className="flex items-center gap-1 p-0.5 rounded-lg bg-[var(--bg-surface)]">
                    {(['light', 'dark'] as const).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setTheme(m)}
                        className={`px-3 py-1 rounded-md text-xs capitalize transition ${
                          theme === m ? 'bg-[var(--bg-main)] shadow-sm font-medium' : 'text-[var(--text-muted)]'
                        }`}
                      >
                        {m}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span>Accent color</span>
                  <div className="flex items-center gap-2">
                    {ACCENT_OPTIONS.map((opt) => (
                      <button
                        key={opt.key}
                        type="button"
                        title={opt.label}
                        onClick={() => setAccentColor(opt.key)}
                        className={`w-5 h-5 rounded-full ${opt.dot} transition-transform ${
                          accentColor === opt.key
                            ? 'ring-2 ring-offset-2 ring-[var(--text-primary)] scale-110'
                            : 'opacity-70 hover:opacity-100'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Content font size</div>
                    <div className="text-xs text-[var(--text-muted)]">调整界面基础字号大小</div>
                  </div>
                  <select
                    value={typeof settings.ui_font_size === 'string' ? settings.ui_font_size : '14px'}
                    onChange={(e) => {
                      document.documentElement.style.fontSize = e.target.value;
                      patch({ ui_font_size: e.target.value });
                    }}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                  >
                    <option value="13px">Compact (13px)</option>
                    <option value="14px">Default (14px)</option>
                    <option value="15px">Comfortable (15px)</option>
                    <option value="16px">Large (16px)</option>
                  </select>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Streamer Mode</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      自动打码隐藏对话中的 API Key、密码与邮箱等敏感信息
                    </div>
                  </div>
                  <Toggle
                    checked={Boolean(settings.streamer_mode)}
                    onChange={(next) => patch({ streamer_mode: next })}
                  />
                </div>
              </div>
            )}

            {activeTab === 'notifications' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Responses</div>
                    <div className="text-xs text-[var(--text-muted)]">后台标签页收到完整回复时发送桌面通知</div>
                  </div>
                  <Toggle
                    checked={Boolean(settings.notify_responses)}
                    onChange={async (next) => {
                      if (next && 'Notification' in window && Notification.permission === 'default') {
                        await Notification.requestPermission();
                      }
                      patch({ notify_responses: next });
                    }}
                  />
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Tasks & Schedules</div>
                    <div className="text-xs text-[var(--text-muted)]">后台定时任务完成时提醒</div>
                  </div>
                  <Toggle
                    checked={settings.notify_tasks !== false}
                    onChange={(next) => patch({ notify_tasks: next })}
                  />
                </div>
              </div>
            )}

            {activeTab === 'voice' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span>Voice</span>
                  <div className="flex items-center gap-2">
                    <select
                      value={typeof settings.speech_voice === 'string' ? settings.speech_voice : ''}
                      onChange={(e) => patch({ speech_voice: e.target.value })}
                      className="max-w-[200px] px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                    >
                      <option value="">System default</option>
                      {voices.slice(0, 25).map((v) => (
                        <option key={v.name} value={v.name}>
                          {v.name} ({v.lang})
                        </option>
                      ))}
                    </select>
                    <button
                      type="button"
                      onClick={() => {
                        if (!('speechSynthesis' in window)) return;
                        window.speechSynthesis.cancel();
                        const u = new SpeechSynthesisUtterance('你好，这是语音朗读预览。');
                        u.rate = typeof settings.speech_rate === 'number' ? settings.speech_rate : 1.0;
                        window.speechSynthesis.speak(u);
                      }}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full border border-[var(--border-strong)] hover:bg-[var(--bg-surface)] text-xs"
                    >
                      <Play className="w-3 h-3" />
                      Play
                    </button>
                  </div>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span>Speech speed</span>
                  <select
                    value={typeof settings.speech_rate === 'number' ? settings.speech_rate : 1.0}
                    onChange={(e) => patch({ speech_rate: parseFloat(e.target.value) })}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                  >
                    <option value={0.8}>0.8x</option>
                    <option value={1.0}>1.0x</option>
                    <option value={1.2}>1.2x</option>
                    <option value={1.5}>1.5x</option>
                  </select>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <span>Auto-read replies</span>
                  <Toggle
                    checked={Boolean(settings.speech_auto_read)}
                    onChange={(next) => patch({ speech_auto_read: next })}
                  />
                </div>
                <div className="py-4 space-y-2.5">
                  <div>
                    <div className="font-medium">Personal dictation word list</div>
                    <div className="text-xs text-[var(--text-muted)]">保存常用专业术语，提高语音听写识别准确率</div>
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={voiceDictInput}
                      onChange={(e) => setVoiceDictInput(e.target.value)}
                      placeholder="例如：LiteLLM、FastAPI、Qwen..."
                      className="flex-1 px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        const w = voiceDictInput.trim();
                        if (!w || voiceDict.includes(w)) return;
                        setVoiceDictInput('');
                        patch({ voice_dictionary: [...voiceDict, w] }, '已添加词条');
                      }}
                      className="px-3.5 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                    >
                      Add
                    </button>
                  </div>
                  {voiceDict.length > 0 && (
                    <div className="flex flex-wrap gap-1.5 pt-1">
                      {voiceDict.map((w) => (
                        <span
                          key={w}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] text-xs"
                        >
                          {w}
                          <button
                            type="button"
                            onClick={() =>
                              patch({ voice_dictionary: voiceDict.filter((x) => x !== w) }, '已移除词条')
                            }
                            className="text-[var(--text-muted)] hover:text-rose-500"
                          >
                            ×
                          </button>
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              </div>
            )}

            {activeTab === 'shortcuts' && (
              <div className="divide-y divide-[var(--border-subtle)] text-xs">
                {[
                  ['Search chats / Command palette', 'Ctrl + K'],
                  ['New chat', 'Ctrl + Shift + O'],
                  ['Send message', 'Enter (or Ctrl+Enter)'],
                  ['New line in composer', 'Shift + Enter'],
                  ['Close dialogs & menus', 'Esc'],
                ].map(([label, keys]) => (
                  <div key={label} className="py-3 flex items-center justify-between">
                    <span>{label}</span>
                    <kbd className="px-2 py-0.5 rounded bg-[var(--bg-surface)] font-mono text-[11px]">{keys}</kbd>
                  </div>
                ))}
              </div>
            )}

            {activeTab === 'accessibility' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">High contrast mode</div>
                    <div className="text-xs text-[var(--text-muted)]">增强文字与边框对比度</div>
                  </div>
                  <Toggle
                    checked={Boolean(settings.high_contrast)}
                    onChange={(next) => patch({ high_contrast: next })}
                  />
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Explain selected text</div>
                    <div className="text-xs text-[var(--text-muted)]">划选消息文本时显示“Ask ChatGPT”引用按钮</div>
                  </div>
                  <Toggle
                    checked={settings.explain_selection !== false}
                    onChange={(next) => patch({ explain_selection: next })}
                  />
                </div>
              </div>
            )}

            {activeTab === 'configuration' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Approval policy</div>
                    <div className="text-xs text-[var(--text-muted)]">工具写文件、运行命令或提交 Git 的默认确认策略</div>
                  </div>
                  <select
                    value={approvalMode}
                    onChange={(e) => setApprovalMode(e.target.value as ApprovalMode)}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                  >
                    <option value="ask">Ask for approval</option>
                    <option value="auto">Auto-approve</option>
                    <option value="read_only">Read-only</option>
                  </select>
                </div>
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Web search mode</div>
                    <div className="text-xs text-[var(--text-muted)]">联网搜索策略</div>
                  </div>
                  <select
                    value={typeof settings.web_search_mode === 'string' ? settings.web_search_mode : 'live'}
                    onChange={(e) => patch({ web_search_mode: e.target.value })}
                    className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                  >
                    <option value="live">Live</option>
                    <option value="cached">Cached</option>
                    <option value="disabled">Disabled</option>
                  </select>
                </div>
              </div>
            )}

            {activeTab === 'providers' && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[var(--text-muted)]">
                    管理本地与云端大模型提供商（API Key 已自动脱敏）。
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveModal('providers')}
                    className="px-3.5 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                  >
                    Manage Providers
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl px-4">
                  {providers.length === 0 ? (
                    <p className="py-6 text-xs text-center text-[var(--text-muted)]">暂无模型提供商</p>
                  ) : (
                    providers.map((p) => (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                        <div>
                          <div className="font-medium">{p.name}</div>
                          <div className="text-xs text-[var(--text-muted)] font-mono">
                            {p.provider_type} · {p.models.length} models · {p.api_key || 'No key'}
                          </div>
                        </div>
                        <span
                          className={`text-[11px] px-2 py-0.5 rounded-full ${
                            p.is_enabled ? 'bg-emerald-500/10 text-emerald-600' : 'bg-zinc-500/10 text-zinc-500'
                          }`}
                        >
                          {p.is_enabled ? 'Enabled' : 'Disabled'}
                        </span>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {activeTab === 'git' && (
              <div className="space-y-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Branch prefix</label>
                  <input
                    type="text"
                    value={branchPrefix}
                    onChange={(e) => setBranchPrefix(e.target.value)}
                    className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs font-mono focus:outline-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Commit instructions</label>
                  <textarea
                    rows={2}
                    value={commitInstr}
                    onChange={(e) => setCommitInstr(e.target.value)}
                    placeholder="例如：使用 Conventional Commits 格式编写提交信息"
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none resize-none"
                  />
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium">Pull request instructions</label>
                  <textarea
                    rows={2}
                    value={prInstr}
                    onChange={(e) => setPrInstr(e.target.value)}
                    placeholder="例如：PR 描述包含改动背景、测试结果与风险点"
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none resize-none"
                  />
                </div>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() =>
                      patch({
                        git_branch_prefix: branchPrefix,
                        git_commit_instructions: commitInstr,
                        git_pr_instructions: prInstr,
                      })
                    }
                    className="px-4 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                  >
                    Save Git Settings
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'code_review' && (
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-muted)]">
                  全局 Code Review 指导原则，会在执行自动代码审查时自动附加。
                </p>
                <textarea
                  rows={4}
                  value={reviewInstr}
                  onChange={(e) => setReviewInstr(e.target.value)}
                  placeholder="例如：重点关注边界条件、安全风险与数据模型复杂度..."
                  className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none resize-none"
                />
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={() => patch({ code_review_instructions: reviewInstr })}
                    className="px-4 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                  >
                    Save
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'hooks' && (
              <div className="space-y-4">
                <form onSubmit={handleAddHook} className="space-y-2 p-3.5 rounded-xl bg-[var(--bg-surface)]">
                  <div className="grid grid-cols-2 gap-2">
                    <select
                      value={newHookEvent}
                      onChange={(e) => setNewHookEvent(e.target.value as HookConfig['event'])}
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                    >
                      <option value="PreToolUse">PreToolUse</option>
                      <option value="PostToolUse">PostToolUse</option>
                      <option value="Stop">Stop</option>
                      <option value="UserPromptSubmit">UserPromptSubmit</option>
                      <option value="SessionStart">SessionStart</option>
                      <option value="PreCompact">PreCompact</option>
                    </select>
                    <input
                      type="text"
                      value={newHookMatcher}
                      onChange={(e) => setNewHookMatcher(e.target.value)}
                      placeholder="Matcher（如 write_file|edit_file）"
                      className="px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-mono focus:outline-none"
                    />
                  </div>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newHookCmd}
                      onChange={(e) => setNewHookCmd(e.target.value)}
                      placeholder="Shell command..."
                      className="flex-1 px-2.5 py-1.5 rounded-lg bg-[var(--bg-main)] border border-[var(--border-subtle)] text-xs font-mono focus:outline-none"
                    />
                    <button
                      type="submit"
                      className="px-3.5 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                    >
                      Add Hook
                    </button>
                  </div>
                </form>
                <div className="divide-y divide-[var(--border-subtle)]">
                  {hooks.length === 0 ? (
                    <p className="py-6 text-xs text-center text-[var(--text-muted)]">暂未配置 Hook</p>
                  ) : (
                    hooks.map((h) => (
                      <div key={h.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                        <div className="min-w-0">
                          <span className="font-semibold mr-2">{h.event}</span>
                          <span className="px-1.5 py-0.5 rounded bg-[var(--bg-surface)] font-mono text-[10.5px] mr-2">
                            {h.matcher || '*'}
                          </span>
                          <code className="text-[var(--text-muted)] truncate">{h.command}</code>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            const next = hooks.filter((x) => x.id !== h.id);
                            await api.saveHooks(next);
                            setHooks(next);
                          }}
                          className="p-1 text-[var(--text-muted)] hover:text-rose-500"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {(activeTab === 'skills' || activeTab === 'plugins' || activeTab === 'mcp') && (
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <p className="text-xs text-[var(--text-muted)]">
                    {activeTab === 'mcp'
                      ? '管理已连接的 MCP stdio / HTTP 服务器。'
                      : '管理插件、外部工具与本地 Python 扩展。'}
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveModal('plugins')}
                    className="px-3.5 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                  >
                    Open Plugins Manager
                  </button>
                </div>
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl px-4">
                  {plugins
                    .filter((p) => (activeTab === 'mcp' ? p.plugin_type.startsWith('mcp') : true))
                    .map((p) => (
                      <div key={p.id} className="py-3 flex items-center justify-between gap-3">
                        <div className="min-w-0">
                          <div className="font-medium truncate">{p.name}</div>
                          <div className="text-xs text-[var(--text-muted)] truncate">
                            {p.plugin_type} · {p.description || 'Extension'}
                          </div>
                        </div>
                        <Toggle
                          checked={p.is_enabled}
                          onChange={async (next) => {
                            await api.updatePlugin(p.id, { is_enabled: next });
                            await refreshPlugins();
                          }}
                        />
                      </div>
                    ))}
                </div>
              </div>
            )}

            {activeTab === 'personalization' && (
              <div className="space-y-5">
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="font-semibold">Custom instructions</span>
                    {pDirty && (
                      <span className="text-[11px] text-amber-600 font-medium">Unsaved changes</span>
                    )}
                  </div>
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      value={nickname}
                      onChange={(e) => {
                        setNickname(e.target.value);
                        setPDirty(true);
                      }}
                      placeholder="Nickname"
                      className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                    />
                    <input
                      type="text"
                      value={occupation}
                      onChange={(e) => {
                        setOccupation(e.target.value);
                        setPDirty(true);
                      }}
                      placeholder="Occupation"
                      className="px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                    />
                  </div>
                  <textarea
                    rows={2}
                    value={aboutUser}
                    onChange={(e) => {
                      setAboutUser(e.target.value);
                      setPDirty(true);
                    }}
                    placeholder="More about you..."
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none resize-none"
                  />
                  <textarea
                    rows={2}
                    value={responseStyle}
                    onChange={(e) => {
                      setResponseStyle(e.target.value);
                      setPDirty(true);
                    }}
                    placeholder="How should responses be styled?"
                    className="w-full px-3 py-2 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none resize-none"
                  />
                  <div className="flex justify-end">
                    <button
                      type="button"
                      onClick={async () => {
                        await patch({
                          personalization_nickname: nickname.trim(),
                          personalization_occupation: occupation.trim(),
                          custom_instructions_about: aboutUser.trim(),
                          custom_instructions_response: responseStyle.trim(),
                        });
                        setPDirty(false);
                      }}
                      className="px-4 py-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-medium"
                    >
                      Save instructions
                    </button>
                  </div>
                </div>

                <div className="pt-4 border-t border-[var(--border-subtle)] space-y-2">
                  <div className="flex items-center justify-between">
                    <div>
                      <div className="font-semibold">AGENTS.md</div>
                      <div className="text-[11px] text-[var(--text-muted)] font-mono truncate max-w-md">
                        {agentsMdPath || 'AGENTS.md'}
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={savingAgents}
                      onClick={async () => {
                        setSavingAgents(true);
                        try {
                          await api.saveWorkspaceAgentsMd(agentsMdDraft);
                          toast('已保存 AGENTS.md');
                        } finally {
                          setSavingAgents(false);
                        }
                      }}
                      className="px-3.5 py-1.5 rounded-full border border-[var(--border-strong)] hover:bg-[var(--bg-surface)] text-xs font-medium"
                    >
                      {savingAgents ? 'Saving...' : 'Save AGENTS.md'}
                    </button>
                  </div>
                  <textarea
                    rows={8}
                    value={agentsMdDraft}
                    onChange={(e) => setAgentsMdDraft(e.target.value)}
                    className="w-full px-3 py-2 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11.5px] font-mono leading-5 focus:outline-none resize-y"
                  />
                </div>

                <div className="pt-4 border-t border-[var(--border-subtle)] flex items-center justify-between">
                  <div>
                    <div className="font-semibold">Codex Memory ({memories.length})</div>
                    <div className="text-xs text-[var(--text-muted)]">允许从对话中记住偏好与项目约定</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <Toggle
                      checked={settings.memory_enabled !== false}
                      onChange={(next) => patch({ memory_enabled: next })}
                    />
                    <button
                      type="button"
                      onClick={() => setActiveModal('memories')}
                      className="px-3 py-1 rounded-full border border-[var(--border-strong)] text-xs"
                    >
                      Manage
                    </button>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'account' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between">
                  <div>
                    <div className="font-medium">{nickname || 'Local Workspace User'}</div>
                    <div className="text-xs text-[var(--text-muted)]">
                      Local-first · {providers.filter((p) => p.is_enabled).length} active providers ·{' '}
                      {automations.length} scheduled tasks
                    </div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-xs font-medium">
                    Local
                  </span>
                </div>
              </div>
            )}

            {activeTab === 'usage' && stats && (
              <div className="space-y-5">
                <div className="grid grid-cols-3 gap-3">
                  <div className="p-4 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Chats</div>
                    <div className="text-xl font-semibold mt-1">{stats.session_count}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Replies</div>
                    <div className="text-xl font-semibold mt-1">{stats.assistant_messages}</div>
                  </div>
                  <div className="p-4 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Total Tokens</div>
                    <div className="text-xl font-semibold mt-1">{stats.total_tokens.toLocaleString()}</div>
                  </div>
                </div>
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-[var(--text-secondary)]">By model</div>
                  {Object.entries(stats.by_model || {}).map(([modelName, bucket]) => {
                    const pct = Math.min(100, Math.round((bucket.total_tokens / Math.max(1, stats.total_tokens)) * 100));
                    return (
                      <div key={modelName} className="space-y-1 text-xs">
                        <div className="flex justify-between">
                          <span className="font-mono">{modelName}</span>
                          <span className="text-[var(--text-muted)]">
                            {bucket.messages} msgs · {bucket.total_tokens.toLocaleString()} tok
                          </span>
                        </div>
                        <div className="h-1.5 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                          <div className="h-full bg-[#2563eb]" style={{ width: `${pct}%` }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}

            {activeTab === 'data_controls' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between gap-4">
                  <div>
                    <div className="font-medium">Export all data</div>
                    <div className="text-xs text-[var(--text-muted)]">导出全部对话记录、项目、预设、记忆与插件配置 JSON</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={handleExport}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border-strong)] hover:bg-[var(--bg-surface)] text-xs font-medium"
                    >
                      <Download className="w-3.5 h-3.5" />
                      Export
                    </button>
                    <label className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full border border-[var(--border-strong)] hover:bg-[var(--bg-surface)] text-xs font-medium cursor-pointer">
                      <Upload className="w-3.5 h-3.5" />
                      Import
                      <input type="file" accept=".json" className="hidden" onChange={handleImport} />
                    </label>
                  </div>
                </div>
              </div>
            )}

            {activeTab === 'archived_chats' && (
              <div className="space-y-3">
                <input
                  type="text"
                  value={archivedQuery}
                  onChange={(e) => setArchivedQuery(e.target.value)}
                  placeholder="搜索已归档对话..."
                  className="w-full px-3 py-1.5 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
                />
                <div className="divide-y divide-[var(--border-subtle)] border border-[var(--border-subtle)] rounded-xl px-4">
                  {archivedList.filter((s) => !archivedQuery.trim() || s.title.toLowerCase().includes(archivedQuery.toLowerCase())).length === 0 ? (
                    <p className="py-8 text-xs text-center text-[var(--text-muted)]">暂无已归档对话</p>
                  ) : (
                    archivedList
                      .filter((s) => !archivedQuery.trim() || s.title.toLowerCase().includes(archivedQuery.toLowerCase()))
                      .map((s) => (
                        <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="font-medium truncate">{s.title}</div>
                            <div className="text-[11px] text-[var(--text-muted)]">
                              {(s.updated_at || s.created_at).slice(0, 10)}
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 shrink-0">
                            <button
                              type="button"
                              onClick={() => handleUnarchive(s)}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-xs"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Unarchive
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDeleteArchived(s)}
                              className="p-1.5 rounded-full text-[var(--text-muted)] hover:text-rose-500"
                              title="Delete"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))
                  )}
                </div>
              </div>
            )}

            {activeTab === 'storage' && storageInfo && (
              <div className="space-y-4">
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  <div className="p-3.5 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Total</div>
                    <div className="text-base font-semibold mt-0.5">{formatBytes(storageInfo.total_bytes)}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Database</div>
                    <div className="text-base font-semibold mt-0.5">{formatBytes(storageInfo.db_bytes)}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Uploads</div>
                    <div className="text-base font-semibold mt-0.5">{formatBytes(storageInfo.uploads_bytes)}</div>
                  </div>
                  <div className="p-3.5 rounded-xl bg-[var(--bg-surface)]">
                    <div className="text-[11px] text-[var(--text-muted)]">Sandboxes</div>
                    <div className="text-base font-semibold mt-0.5">{formatBytes(storageInfo.sandboxes_bytes)}</div>
                  </div>
                </div>
                <div className="pt-2 flex items-center justify-between border-t border-[var(--border-subtle)]">
                  <div className="text-xs text-[var(--text-muted)]">
                    共 {storageInfo.total_sessions} 条对话，其中 {storageInfo.archived_count} 条已归档
                  </div>
                  <button
                    type="button"
                    disabled={storageInfo.archived_count === 0}
                    onClick={async () => {
                      if (!window.confirm(`确认清理全部 ${storageInfo.archived_count} 条已归档对话？`)) return;
                      const res = await api.cleanupStorage(true);
                      setStorageInfo(await api.getStorageSummary());
                      await refreshSessions();
                      toast(`已清理 ${res.deleted_sessions} 条归档对话`);
                    }}
                    className="px-3.5 py-1.5 rounded-full bg-rose-600 hover:bg-rose-700 disabled:opacity-40 text-white text-xs font-medium"
                  >
                    Clean up archived chats
                  </button>
                </div>
              </div>
            )}

            {activeTab === 'security' && (
              <div className="divide-y divide-[var(--border-subtle)]">
                <div className="py-3.5 flex items-center justify-between">
                  <div>
                    <div className="font-medium">Workspace boundary guard</div>
                    <div className="text-xs text-[var(--text-muted)]">严格拦截路径穿越与 .git 内部写入</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-xs font-medium">
                    Enforced
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between">
                  <div>
                    <div className="font-medium">API key masking</div>
                    <div className="text-xs text-[var(--text-muted)]">所有查询接口脱敏返回，支持 env:VAR 引用环境变量</div>
                  </div>
                  <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 text-xs font-medium">
                    Active
                  </span>
                </div>
                <div className="py-3.5 flex items-center justify-between">
                  <div>
                    <div className="font-medium">Reset local UI cache</div>
                    <div className="text-xs text-[var(--text-muted)]">重置本地主题、配色与偏好缓存（不删数据库）</div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      localStorage.clear();
                      setAccentColor('default');
                      setTheme('light');
                      toast('已重置本地 UI 缓存');
                    }}
                    className="px-3.5 py-1.5 rounded-full border border-[var(--border-strong)] text-xs font-medium"
                  >
                    Reset
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
