import React, { useEffect, useMemo, useState } from 'react';
import {
  Clock,
  Code2,
  FileCode2,
  FileSpreadsheet,
  FileText,
  GitBranch,
  Globe,
  Link2,
  Plus,
} from 'lucide-react';
import { api } from '../api/client';
import { useAppStore } from '../store/useAppStore';
import type {
  Automation,
  CanvasArtifact,
  CitationSource,
  Message,
  ProjectGitSummary,
} from '../types';

export interface SummaryOutputItem {
  id: string;
  title: string;
  subtitle: string;
  language: string;
  code: string;
  imageUrl?: string;
  filePath?: string;
  kind: 'image' | 'file' | 'code' | 'chart';
}

export function extractChatSources(messages: Message[]): CitationSource[] {
  const seen = new Set<string>();
  const out: CitationSource[] = [];
  for (const m of messages) {
    for (const tc of m.tool_calls || []) {
      if (!tc.output) continue;
      try {
        const parsed = JSON.parse(tc.output);
        if (Array.isArray(parsed?.results)) {
          for (const r of parsed.results) {
            if (r?.url && !seen.has(r.url)) {
              seen.add(r.url);
              out.push({ title: r.title || r.url, url: r.url, snippet: r.snippet });
            }
          }
        }
      } catch {
        // ignore
      }
    }
    const urlRegex = /https?:\/\/[^\s)>\]"']+/g;
    const matches = (m.content || '').match(urlRegex) || [];
    for (const url of matches) {
      const clean = url.replace(/[.,;:]+$/, '');
      if (!seen.has(clean)) {
        seen.add(clean);
        out.push({ title: clean, url: clean });
      }
    }
  }
  return out;
}

export function extractChatOutputs(messages: Message[]): SummaryOutputItem[] {
  const outputs: SummaryOutputItem[] = [];
  const seenFiles = new Set<string>();
  const seenImages = new Set<string>();
  let codeCounter = 1;

  for (const m of messages) {
    if (m.role !== 'assistant') continue;

    for (const tc of m.tool_calls || []) {
      // Generated images from image_gen or run_python
      if (tc.output) {
        try {
          const parsed = JSON.parse(tc.output);
          if (tc.name === 'image_gen' && typeof parsed?.url === 'string' && !seenImages.has(parsed.url)) {
            seenImages.add(parsed.url);
            outputs.push({
              id: `img-${tc.call_id}`,
              title: '生成的图像',
              subtitle: '图像',
              language: 'image',
              code: parsed.url,
              imageUrl: parsed.url,
              kind: 'image',
            });
          }
          if (Array.isArray(parsed?.images)) {
            for (const img of parsed.images) {
              if (img?.url && !seenImages.has(img.url)) {
                seenImages.add(img.url);
                outputs.push({
                  id: `py-img-${img.url}`,
                  title: img.filename || '生成的图像',
                  subtitle: '图像',
                  language: 'image',
                  code: img.url,
                  imageUrl: img.url,
                  kind: 'image',
                });
              }
            }
          }
          if (tc.name === 'visualize_data' && parsed?.chart_type) {
            outputs.push({
              id: `chart-${tc.call_id}`,
              title: String(parsed.title || '图表'),
              subtitle: '图表',
              language: 'chart',
              code: JSON.stringify(parsed, null, 2),
              kind: 'chart',
            });
          }
        } catch {
          // ignore
        }
      }

      if ((tc.name === 'write_file' || tc.name === 'edit_file') && tc.arguments) {
        const path = String(tc.arguments.path || tc.arguments.file_path || '');
        if (!path || seenFiles.has(path)) continue;
        seenFiles.add(path);
        const filename = path.split(/[\\/]/).pop() || path;
        const ext = filename.split('.').pop()?.toLowerCase() || 'text';
        const content =
          typeof tc.arguments.content === 'string'
            ? tc.arguments.content
            : typeof tc.arguments.new_text === 'string'
              ? tc.arguments.new_text
              : '';
        outputs.push({
          id: `file-${path}`,
          title: filename,
          subtitle: '文件',
          language: ext,
          code: content,
          filePath: path,
          kind: 'file',
        });
      }
    }

    const regex = /```([a-zA-Z0-9_-]*)\n([\s\S]*?)```/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(m.content || '')) !== null) {
      const lang = (match[1] || 'text').toLowerCase();
      const code = (match[2] || '').trim();
      const lineCount = code.split('\n').length;
      if (code.length < 80 && lineCount < 4) continue;
      outputs.push({
        id: `${m.id}-${codeCounter}`,
        title: `${(lang || 'text').toUpperCase()} 片段 #${codeCounter}`,
        subtitle: `${lineCount} 行`,
        language: lang,
        code,
        kind: 'code',
      });
      codeCounter += 1;
    }
  }
  return outputs;
}

const CREATE_OPTIONS = [
  {
    label: '文档 (Markdown)',
    icon: FileText,
    artifact: { title: '新建文档.md', language: 'markdown', code: '# 新建文档\n\n' },
  },
  {
    label: '代码 (Python)',
    icon: Code2,
    artifact: { title: 'script.py', language: 'python', code: '# Python script\n\nprint("Hello")\n' },
  },
  {
    label: '网页预览 (HTML)',
    icon: Globe,
    artifact: {
      title: 'index.html',
      language: 'html',
      code: '<!doctype html>\n<html><head><meta charset="utf-8"><title>Preview</title></head><body style="font-family:sans-serif;padding:24px;"><h1>Hello</h1></body></html>',
    },
  },
  {
    label: '表格 (CSV)',
    icon: FileSpreadsheet,
    artifact: { title: 'data.csv', language: 'csv', code: 'Name,Value\nA,100\nB,200\n' },
  },
];

interface ChatSummaryCardProps {
  messages: Message[];
  projectId: string | null;
  projectName?: string | null;
  onOpenCanvas: (artifact: CanvasArtifact) => void;
  onOpenAllSources: (sources: CitationSource[]) => void;
}

export const ChatSummaryCard: React.FC<ChatSummaryCardProps> = ({
  messages,
  projectId,
  projectName,
  onOpenCanvas,
  onOpenAllSources,
}) => {
  const { openBrowserTab, openOutputTab, openSpecialTab, setActiveModal } = useAppStore();
  const [createMenuOpen, setCreateMenuOpen] = useState(false);
  const [quickUrlOpen, setQuickUrlOpen] = useState(false);
  const [quickUrlValue, setQuickUrlValue] = useState('');
  const [manualSources, setManualSources] = useState<CitationSource[]>([]);
  const [automations, setAutomations] = useState<Automation[]>([]);
  const [gitInfo, setGitInfo] = useState<ProjectGitSummary | null>(null);

  useEffect(() => {
    api
      .listAutomations()
      .then((list) => setAutomations(list.filter((a) => a.enabled)))
      .catch(() => setAutomations([]));
  }, []);

  useEffect(() => {
    if (!projectId) {
      setGitInfo(null);
      return;
    }
    api
      .getProjectGit(projectId)
      .then((info) => setGitInfo(info.is_git_repo ? info : null))
      .catch(() => setGitInfo(null));
  }, [projectId]);

  const outputs = useMemo(() => extractChatOutputs(messages), [messages]);
  const sources = useMemo(() => {
    const base = extractChatSources(messages);
    const seen = new Set(base.map((s) => s.url));
    return [...manualSources.filter((s) => !seen.has(s.url)), ...base];
  }, [messages, manualSources]);

  const handleOpenOutput = async (o: SummaryOutputItem) => {
    if (o.kind === 'file' && o.filePath && projectId) {
      try {
        const f = await api.readProjectFile(projectId, o.filePath);
        onOpenCanvas({
          title: f.name,
          language: f.language,
          code: f.content,
          filePath: f.path,
          projectId,
        });
        return;
      } catch {
        // fallback
      }
    }
    onOpenCanvas({
      title: o.title,
      language: o.language,
      code: o.code,
      filePath: o.filePath,
      projectId: projectId || undefined,
    });
  };

  const handleAddSource = (e: React.FormEvent) => {
    e.preventDefault();
    const val = quickUrlValue.trim();
    if (!val) return;
    const normalized = /^https?:\/\//i.test(val)
      ? val
      : /^(localhost|127\.0\.0\.1)(:\d+)?(\/|$)/i.test(val)
        ? `http://${val}`
        : `https://${val}`;
    setManualSources((prev) =>
      prev.some((s) => s.url === normalized) ? prev : [{ title: normalized, url: normalized }, ...prev]
    );
    openBrowserTab(normalized);
    setQuickUrlValue('');
    setQuickUrlOpen(false);
  };

  return (
    <div className="absolute top-3 right-4 z-20 w-[248px] max-h-[calc(100%-24px)] overflow-y-auto rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-main)] shadow-[0_4px_20px_rgba(0,0,0,0.08)] p-3.5 space-y-3.5 text-xs">
      {/* 定时任务 */}
      {automations.length > 0 && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-[var(--text-muted)]">定时任务</div>
          {automations.slice(0, 2).map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => setActiveModal('automations')}
              className="w-full text-left flex items-center gap-2 py-1 px-1 rounded-lg hover:bg-[var(--bg-surface)] transition"
            >
              <Clock className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0" />
              <span className="truncate flex-1 font-medium text-[var(--text-primary)]">
                {a.name}
              </span>
              <span className="text-[10.5px] text-[var(--text-muted)] shrink-0">
                {a.interval_minutes >= 60 ? `每${Math.round(a.interval_minutes / 60)}小时` : `${a.interval_minutes}m`}
              </span>
            </button>
          ))}
        </div>
      )}

      {/* 更改 */}
      {gitInfo && (
        <div className="space-y-1.5">
          <div className="text-[11px] text-[var(--text-muted)]">更改</div>
          <button
            type="button"
            onClick={() => openSpecialTab('changes')}
            className="w-full text-left flex items-center gap-2 py-1 px-1 rounded-lg hover:bg-[var(--bg-surface)] transition"
          >
            <GitBranch className="w-3.5 h-3.5 text-[var(--text-primary)] shrink-0" />
            <span className="truncate text-[var(--text-primary)]">
              {projectName || 'Workspace'} · {gitInfo.branch || 'main'}
            </span>
          </button>
        </div>
      )}

      {/* 输出内容 */}
      <div className="space-y-1.5 relative">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[var(--text-muted)]">输出内容</span>
          <button
            type="button"
            onClick={() => setCreateMenuOpen((v) => !v)}
            className="p-0.5 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
            title="创建输出内容"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {createMenuOpen && (
          <div className="absolute right-0 top-6 z-30 w-44 rounded-xl border border-[var(--border-strong)] bg-[var(--bg-main)] shadow-xl p-1 space-y-0.5">
            {CREATE_OPTIONS.map((opt) => {
              const Icon = opt.icon;
              return (
                <button
                  key={opt.label}
                  type="button"
                  onClick={() => {
                    setCreateMenuOpen(false);
                    openOutputTab(opt.artifact);
                  }}
                  className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-[var(--bg-surface)] flex items-center gap-2"
                >
                  <Icon className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {outputs.length === 0 ? (
          <button
            type="button"
            onClick={() => setCreateMenuOpen(true)}
            className="w-full text-left py-1 px-1 text-[11.5px] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
          >
            暂无输出内容
          </button>
        ) : (
          <div className="space-y-1">
            {outputs.slice(0, 5).map((o) => (
              <button
                key={o.id}
                type="button"
                onClick={() => handleOpenOutput(o)}
                className="w-full text-left flex items-center gap-2 py-1 px-1 rounded-lg hover:bg-[var(--bg-surface)] transition"
              >
                {o.imageUrl ? (
                  <img
                    src={o.imageUrl}
                    alt={o.title}
                    className="w-5 h-5 rounded-md object-cover border border-[var(--border-subtle)] shrink-0"
                  />
                ) : (
                  <FileCode2 className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                )}
                <span className="truncate text-[var(--text-primary)]">{o.title}</span>
              </button>
            ))}
          </div>
        )}
      </div>

      {/* 来源 */}
      <div className="space-y-1.5">
        <div className="flex items-center justify-between">
          <span className="text-[11px] text-[var(--text-muted)]">来源</span>
          <button
            type="button"
            onClick={() => setQuickUrlOpen((v) => !v)}
            className="p-0.5 rounded hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
            title="添加网址来源"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        {quickUrlOpen && (
          <form onSubmit={handleAddSource} className="pb-1">
            <input
              type="text"
              autoFocus
              value={quickUrlValue}
              onChange={(e) => setQuickUrlValue(e.target.value)}
              placeholder="输入网址回车打开..."
              className="w-full px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-[11.5px] focus:outline-none focus:border-[var(--border-strong)]"
            />
          </form>
        )}

        {sources.length === 0 ? (
          <div className="py-1 px-1 text-[11.5px] text-[var(--text-muted)]">暂无来源</div>
        ) : (
          <div className="space-y-1">
            {sources.slice(0, 4).map((s, idx) => {
              let display = s.url;
              try {
                const u = new URL(s.url);
                const host = u.hostname.replace(/^www\./, '');
                const path = u.pathname && u.pathname !== '/' ? u.pathname.replace(/\/$/, '') : '';
                display = `${host}${path}`;
              } catch {
                // keep raw
              }
              return (
                <button
                  key={`${s.url}-${idx}`}
                  type="button"
                  onClick={() => openBrowserTab(s.url, s.title || display)}
                  className="w-full text-left flex items-center gap-2 py-1 px-1 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-primary)] transition"
                  title={s.title || s.url}
                >
                  <Globe className="w-3.5 h-3.5 text-[var(--text-muted)] shrink-0" />
                  <span className="truncate">{display}</span>
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onOpenAllSources(sources)}
              className="w-full text-left flex items-center gap-2 py-1 px-1 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] transition"
            >
              <Link2 className="w-3.5 h-3.5 shrink-0" />
              <span>查看全部</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
};
