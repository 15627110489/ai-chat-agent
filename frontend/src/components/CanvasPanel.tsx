import React, { useEffect, useState } from 'react';
import {
  Check,
  Code2,
  Copy,
  Download,
  ExternalLink,
  Eye,
  FileDown,
  RefreshCw,
  Save,
  Send,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import { api } from '../api/client';
import type { CanvasArtifact } from '../types';

interface CanvasPanelProps {
  artifact: CanvasArtifact | null;
  onClose: () => void;
  onChangeCode: (nextCode: string) => void;
  onAskAI?: (instruction: string, code: string, language: string) => void;
  embedded?: boolean;
}

const WRITING_AI_ACTIONS = [
  { label: '更简短', prompt: '请将这份文稿大幅精简，保留核心信息并提高表达密度' },
  { label: '更详细', prompt: '请扩充这份文稿的细节、论据与示例，使其更充实完整' },
  { label: '通俗易懂', prompt: '请将这份文稿调整为通俗易懂的阅读难度，减少晦涩术语' },
  { label: '最终润色', prompt: '请对这份文稿进行最终润色，优化逻辑衔接、措辞与排版格式' },
  { label: '批注建议', prompt: '请像专业编辑一样逐段给出具体的修改建议与优化方向' },
];

const CODING_AI_ACTIONS = [
  { label: 'Code review', prompt: '请对这份代码做全面 Code Review，指出潜在问题并给出改进版本' },
  { label: 'Add logs', prompt: '请为这份代码的关键路径添加清晰实用的调试日志（logging/console）' },
  { label: 'Fix bugs', prompt: '请排查这份代码中的潜在 Bug 或边界问题并修复，返回完整代码' },
  { label: '添加注释', prompt: '请为这份代码添加清晰简洁的中文注释，并返回完整修改后的代码' },
];

function computeSimpleLineDiff(oldText: string, newText: string): string {
  const a = oldText.split('\n');
  const b = newText.split('\n');
  const m = a.length;
  const n = b.length;
  if (m * n > 250000) {
    const out: string[] = ['@@ Show Changes (Initial vs Current) @@'];
    const maxLen = Math.max(m, n);
    for (let i = 0; i < maxLen; i++) {
      if (a[i] === b[i]) {
        if (a[i] !== undefined) out.push(` ${a[i]}`);
      } else {
        if (a[i] !== undefined) out.push(`-${a[i]}`);
        if (b[i] !== undefined) out.push(`+${b[i]}`);
      }
    }
    return out.join('\n');
  }
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }
  const out: string[] = ['@@ Show Changes (LCS Diff) @@'];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      out.push(` ${a[i]}`);
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      out.push(`-${a[i]}`);
      i++;
    } else {
      out.push(`+${b[j]}`);
      j++;
    }
  }
  while (i < m) out.push(`-${a[i++]}`);
  while (j < n) out.push(`+${b[j++]}`);
  return out.join('\n');
}

const CHART_COLORS = ['#2563eb', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f97316'];

const DiffViewer: React.FC<{ diffText: string }> = ({ diffText }) => {
  const lines = diffText.split('\n');
  return (
    <div className="flex-1 overflow-auto bg-[#0d1117] text-[#c9d1d9] font-mono text-[12px] leading-5 p-3">
      {lines.map((line, i) => {
        let cls = 'text-zinc-300';
        if (line.startsWith('+++') || line.startsWith('---') || line.startsWith('diff ')) {
          cls = 'text-zinc-400 font-semibold';
        } else if (line.startsWith('@@')) {
          cls = 'bg-sky-500/15 text-sky-300 px-1 rounded';
        } else if (line.startsWith('+')) {
          cls = 'bg-emerald-500/15 text-emerald-300';
        } else if (line.startsWith('-')) {
          cls = 'bg-rose-500/15 text-rose-300';
        }
        return (
          <div key={i} className={`whitespace-pre-wrap break-all px-2 ${cls}`}>
            <span className="inline-block w-9 select-none text-zinc-600 text-right pr-2">
              {i + 1}
            </span>
            {line || ' '}
          </div>
        );
      })}
    </div>
  );
};

const ChartViewer: React.FC<{ rawJson: string }> = ({ rawJson }) => {
  const [filter, setFilter] = useState('');
  let spec: {
    title?: string;
    chart_type?: 'bar' | 'line' | 'pie' | 'table';
    labels?: string[];
    values?: number[];
    unit?: string;
    columns?: string[];
    rows?: string[][];
  } = {};
  try {
    spec = JSON.parse(rawJson);
  } catch {
    return <div className="p-4 text-xs text-rose-500">无法解析图表 JSON 数据</div>;
  }

  const labels = spec.labels || [];
  const values = (spec.values || []).map((v) => Number(v) || 0);
  const maxVal = Math.max(1, ...values);

  if (spec.chart_type === 'table' || (spec.columns && spec.columns.length > 0)) {
    const cols = spec.columns || [];
    const rows = (spec.rows || []).filter(
      (r) => !filter.trim() || r.some((cell) => String(cell).toLowerCase().includes(filter.toLowerCase()))
    );
    return (
      <div className="flex-1 overflow-auto p-4 bg-[var(--bg-main)] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h3 className="text-sm font-semibold">{spec.title || 'Data Table'}</h3>
          <input
            type="text"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="筛选数据行..."
            className="px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
          />
        </div>
        <div className="overflow-x-auto rounded-xl border border-[var(--border-subtle)]">
          <table className="w-full text-xs text-left">
            <thead className="bg-[var(--bg-surface)] text-[var(--text-secondary)]">
              <tr>
                {cols.map((c, idx) => (
                  <th key={idx} className="px-3 py-2 font-medium">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((r, ri) => (
                <tr key={ri} className="hover:bg-[var(--bg-surface)]/50">
                  {r.map((cell, ci) => (
                    <td key={ci} className="px-3 py-2">
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    );
  }

  if (spec.chart_type === 'pie') {
    const total = values.reduce((a, b) => a + Math.max(0, b), 0) || 1;
    let cumAngle = 0;
    return (
      <div className="flex-1 overflow-auto p-5 bg-[var(--bg-main)] flex flex-col items-center gap-4">
        <h3 className="text-sm font-semibold">{spec.title}</h3>
        <svg viewBox="-110 -110 220 220" className="w-56 h-56">
          {values.map((v, idx) => {
            const frac = Math.max(0, v) / total;
            const start = cumAngle;
            const end = cumAngle + frac * Math.PI * 2;
            cumAngle = end;
            const x1 = Math.cos(start) * 95;
            const y1 = Math.sin(start) * 95;
            const x2 = Math.cos(end) * 95;
            const y2 = Math.sin(end) * 95;
            const large = frac > 0.5 ? 1 : 0;
            const d = `M 0 0 L ${x1} ${y1} A 95 95 0 ${large} 1 ${x2} ${y2} Z`;
            return (
              <path key={idx} d={d} fill={CHART_COLORS[idx % CHART_COLORS.length]}>
                <title>{`${labels[idx] || idx}: ${v}${spec.unit || ''}`}</title>
              </path>
            );
          })}
        </svg>
        <div className="flex flex-wrap justify-center gap-3 text-xs">
          {labels.map((lbl, idx) => (
            <span key={idx} className="inline-flex items-center gap-1.5">
              <span
                className="w-2.5 h-2.5 rounded-sm"
                style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
              />
              <span>
                {lbl}: <strong>{values[idx]}</strong>
                {spec.unit || ''}
              </span>
            </span>
          ))}
        </div>
      </div>
    );
  }

  // Bar / Line chart
  return (
    <div className="flex-1 overflow-auto p-5 bg-[var(--bg-main)] space-y-4">
      <div className="flex items-center justify-between">
        <h3 className="text-sm font-semibold">{spec.title || 'Chart'}</h3>
        {spec.unit && <span className="text-xs text-[var(--text-muted)]">单位：{spec.unit}</span>}
      </div>
      {spec.chart_type === 'line' ? (
        <svg viewBox="0 0 460 220" className="w-full max-w-[520px] h-56">
          <polyline
            fill="none"
            stroke="#2563eb"
            strokeWidth="2.5"
            points={values
              .map((v, i) => {
                const x = 30 + (i * 400) / Math.max(1, values.length - 1);
                const y = 185 - (v / maxVal) * 155;
                return `${x},${y}`;
              })
              .join(' ')}
          />
          {values.map((v, i) => {
            const x = 30 + (i * 400) / Math.max(1, values.length - 1);
            const y = 185 - (v / maxVal) * 155;
            return (
              <g key={i}>
                <circle cx={x} cy={y} r="4" fill="#2563eb">
                  <title>{`${labels[i] || i}: ${v}${spec.unit || ''}`}</title>
                </circle>
                <text x={x} y="208" textAnchor="middle" fontSize="10" fill="currentColor" opacity="0.65">
                  {(labels[i] || '').slice(0, 10)}
                </text>
              </g>
            );
          })}
        </svg>
      ) : (
        <div className="space-y-2.5">
          {labels.map((lbl, idx) => {
            const pct = Math.max(2, Math.round((values[idx] / maxVal) * 100));
            return (
              <div key={idx} className="space-y-1">
                <div className="flex items-center justify-between text-xs">
                  <span className="truncate">{lbl}</span>
                  <span className="font-mono font-medium">
                    {values[idx]}
                    {spec.unit || ''}
                  </span>
                </div>
                <div className="h-3 rounded-full bg-[var(--bg-surface)] overflow-hidden">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${pct}%`,
                      backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                    }}
                  />
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};

export const CanvasPanel: React.FC<CanvasPanelProps> = ({
  artifact,
  onClose,
  onChangeCode,
  onAskAI,
  embedded = false,
}) => {
  const [tab, setTab] = useState<'preview' | 'code'>('preview');
  const [copied, setCopied] = useState(false);
  const [savingFile, setSavingFile] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [exportingDocx, setExportingDocx] = useState(false);
  const [history, setHistory] = useState<string[]>([]);
  const [showChanges, setShowChanges] = useState(false);
  const [aiPrompt, setAiPrompt] = useState('');
  const [selectedText, setSelectedText] = useState('');
  const [urlDraft, setUrlDraft] = useState('');
  const [iframeTick, setIframeTick] = useState(0);

  const langLower = (artifact?.language || '').toLowerCase();
  const canPreview =
    Boolean(artifact) && ['html', 'svg', 'htm', 'diff', 'chart', 'url'].includes(langLower);

  useEffect(() => {
    if (artifact) {
      setTab(canPreview ? 'preview' : 'code');
      if (langLower === 'url') {
        setUrlDraft(artifact.code.trim() || 'http://127.0.0.1:5173');
      }
    }
  }, [artifact?.title, artifact?.language, canPreview, langLower]);

  if (!artifact) return null;

  const updateWithHistory = (next: string) => {
    setHistory((prev) => [...prev.slice(-19), artifact.code]);
    onChangeCode(next);
  };

  const handleUndo = () => {
    if (!history.length) return;
    const prev = history[history.length - 1];
    setHistory((h) => h.slice(0, -1));
    onChangeCode(prev);
  };

  const handleCopy = async () => {
    await navigator.clipboard.writeText(artifact.code);
    setCopied(true);
    setTimeout(() => setCopied(false), 1800);
  };

  const handleSaveToWorkspace = async () => {
    if (!artifact.projectId || !artifact.filePath) return;
    setSavingFile(true);
    try {
      await api.saveProjectFile(artifact.projectId, artifact.filePath, artifact.code);
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 1800);
    } finally {
      setSavingFile(false);
    }
  };

  const handleExportDocx = async () => {
    setExportingDocx(true);
    try {
      const blob = await api.exportDocx(artifact.title, artifact.code);
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${artifact.title.replace(/\s+/g, '_')}.docx`;
      a.click();
      URL.revokeObjectURL(url);
    } finally {
      setExportingDocx(false);
    }
  };

  const handleDownload = () => {
    const ext = artifact.language || 'txt';
    const blob = new Blob([artifact.code], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${artifact.title.replace(/\s+/g, '_')}.${ext}`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePopOut = () => {
    if (langLower === 'url') {
      window.open(artifact.code, '_blank', 'width=1024,height=760');
      return;
    }
    const win = window.open('', '_blank', 'width=960,height=740');
    if (!win) return;
    if (langLower === 'html' || langLower === 'htm' || langLower === 'svg') {
      win.document.write(srcDoc);
    } else {
      const escaped = artifact.code
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;');
      win.document.write(
        `<!doctype html><html><head><title>${artifact.title}</title><style>body{margin:0;padding:20px;background:#0d1117;color:#e6edf3;font-family:ui-monospace,Consolas,monospace;font-size:13px;line-height:1.6;white-space:pre-wrap;}</style></head><body>${escaped}</body></html>`
      );
    }
    win.document.close();
  };

  const submitAiEdit = (instruction: string) => {
    const trimmed = instruction.trim();
    if (!trimmed || !onAskAI) return;
    setAiPrompt('');
    if (selectedText.trim()) {
      onAskAI(
        `${trimmed}\n\n（请仅针对以下选中片段进行修改，其余部分保持不变：\n\`\`\`${artifact.language}\n${selectedText}\n\`\`\`）`,
        artifact.code,
        artifact.language
      );
      setSelectedText('');
      return;
    }
    onAskAI(trimmed, artifact.code, artifact.language);
  };

  const srcDoc =
    langLower === 'svg'
      ? `<!doctype html><html><body style="margin:0;display:flex;align-items:center;justify-content:center;min-height:100vh;background:#111;">${artifact.code}</body></html>`
      : artifact.code;

  return (
    <aside
      className={
        embedded
          ? 'w-full h-full flex-1 min-h-0 bg-[var(--bg-sidebar)] flex flex-col'
          : 'w-[46%] min-w-[380px] max-w-[740px] shrink-0 border-l border-[var(--border-subtle)] bg-[var(--bg-sidebar)] flex flex-col h-full'
      }
    >
      <div className="h-12 px-3.5 border-b border-[var(--border-subtle)] flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0">
          <span className="text-[13px] font-semibold truncate">{artifact.title}</span>
          <span className="text-[10.5px] font-mono px-1.5 py-0.5 rounded bg-[var(--bg-surface)] text-[var(--text-secondary)]">
            {artifact.language || 'text'}
          </span>
        </div>

        <div className="flex items-center gap-1">
          {canPreview && (
            <div className="flex items-center bg-[var(--bg-surface)] rounded-lg p-0.5 mr-1">
              <button
                type="button"
                onClick={() => setTab('preview')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition ${
                  tab === 'preview'
                    ? 'bg-[var(--bg-main)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Eye className="w-3 h-3" />
                预览
              </button>
              <button
                type="button"
                onClick={() => setTab('code')}
                className={`inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] transition ${
                  tab === 'code'
                    ? 'bg-[var(--bg-main)] text-[var(--text-primary)] shadow-sm'
                    : 'text-[var(--text-secondary)]'
                }`}
              >
                <Code2 className="w-3 h-3" />
                源码
              </button>
            </div>
          )}

          {artifact.projectId && artifact.filePath && (
            <button
              type="button"
              onClick={handleSaveToWorkspace}
              disabled={savingFile}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-[var(--accent-bg)] text-[var(--accent-fg)] text-[11px] font-medium hover:opacity-90 disabled:opacity-50"
              title={`保存到 ${artifact.filePath}`}
            >
              {savedNotice ? <Check className="w-3 h-3" /> : <Save className="w-3 h-3" />}
              {savedNotice ? '已保存' : '保存'}
            </button>
          )}

          {langLower === 'markdown' && (
            <button
              type="button"
              onClick={handleExportDocx}
              disabled={exportingDocx}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[11px]"
              title="导出 Word (.docx)"
            >
              <FileDown className="w-3.5 h-3.5" />
              DOCX
            </button>
          )}

          {history.length > 0 && (
            <>
              <button
                type="button"
                onClick={() => setShowChanges((v) => !v)}
                className={`px-2 py-1 rounded-lg text-[11px] font-medium transition ${
                  showChanges
                    ? 'bg-sky-500/15 text-[#2563eb]'
                    : 'bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
                }`}
                title="对比初始版本与当前改动 (Show changes)"
              >
                Changes
              </button>
              <button
                type="button"
                onClick={handleUndo}
                className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
                title="撤销修改"
              >
                <Undo2 className="w-3.5 h-3.5" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleCopy}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
            title="复制"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
          <button
            type="button"
            onClick={handlePopOut}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
            title="独立窗口弹出 (Pop Out)"
          >
            <ExternalLink className="w-3.5 h-3.5" />
          </button>
          <button
            type="button"
            onClick={handleDownload}
            className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
            title="下载文件"
          >
            <Download className="w-3.5 h-3.5" />
          </button>
          {!embedded && (
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)]"
              title="关闭 Canvas"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      </div>

      <div className="flex-1 min-h-0 flex flex-col">
        {showChanges && history.length > 0 ? (
          <DiffViewer diffText={computeSimpleLineDiff(history[0], artifact.code)} />
        ) : tab === 'preview' && canPreview ? (
          langLower === 'diff' ? (
            <DiffViewer diffText={artifact.code} />
          ) : langLower === 'chart' ? (
            <ChartViewer rawJson={artifact.code} />
          ) : langLower === 'url' ? (
            <div className="flex-1 flex flex-col min-h-0">
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  onChangeCode(urlDraft.trim());
                  setIframeTick((t) => t + 1);
                }}
                className="px-3 py-2 border-b border-[var(--border-subtle)] bg-[var(--bg-main)] flex items-center gap-1.5 text-xs"
              >
                <input
                  type="text"
                  value={urlDraft}
                  onChange={(e) => setUrlDraft(e.target.value)}
                  placeholder="http://127.0.0.1:5173"
                  className="flex-1 px-2.5 py-1 rounded-lg bg-[var(--bg-surface)] border border-[var(--border-subtle)] font-mono text-[11px] focus:outline-none"
                />
                <button
                  type="submit"
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  title="刷新预览"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                </button>
                <a
                  href={artifact.code}
                  target="_blank"
                  rel="noreferrer"
                  className="p-1.5 rounded-lg hover:bg-[var(--bg-surface)] text-[var(--text-secondary)]"
                  title="在新标签页打开"
                >
                  <ExternalLink className="w-3.5 h-3.5" />
                </a>
              </form>
              <iframe
                key={iframeTick}
                title="Live Localhost Preview"
                src={artifact.code}
                className="flex-1 w-full bg-white border-0"
              />
            </div>
          ) : (
            <iframe
              title="Canvas Preview"
              sandbox="allow-scripts"
              srcDoc={srcDoc}
              className="w-full h-full bg-white border-0"
            />
          )
        ) : (
          <textarea
            value={artifact.code}
            onChange={(e) => updateWithHistory(e.target.value)}
            onSelect={(e) => {
              const el = e.currentTarget;
              const sel = el.value.slice(el.selectionStart, el.selectionEnd);
              setSelectedText(sel.length >= 2 ? sel : '');
            }}
            spellCheck={false}
            className="w-full h-full p-4 bg-[#0d1117] text-[#e6edf3] font-mono text-xs leading-6 focus:outline-none resize-none"
          />
        )}
      </div>

      {/* Bidirectional AI Co-editing & Selection-Targeted Bar */}
      {onAskAI && langLower !== 'url' && (
        <div className="p-3 border-t border-[var(--border-subtle)] bg-[var(--bg-main)] space-y-2">
          {selectedText && (
            <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-xl bg-sky-500/10 border border-sky-500/25 text-[11px] text-[#2563eb]">
              <span className="truncate">
                已选中 {selectedText.length} 字符 — 快捷操作与指令将仅作用于选中片段
              </span>
              <button
                type="button"
                onClick={() => setSelectedText('')}
                className="shrink-0 hover:opacity-75"
              >
                <X className="w-3 h-3" />
              </button>
            </div>
          )}
          <div className="flex items-center flex-wrap gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[var(--text-muted)]" />
            {(selectedText
              ? [
                  { label: '更精简', prompt: '请将选中内容改写得更精简清晰' },
                  { label: '更详细', prompt: '请扩充选中内容的细节与说明' },
                  { label: '润色语气', prompt: '请润色选中内容的表达使其更自然专业' },
                  { label: '修复选中代码', prompt: '请排查并修复选中代码中的问题' },
                ]
              : ['markdown', 'md', 'text', 'txt'].includes(langLower)
                ? WRITING_AI_ACTIONS
                : CODING_AI_ACTIONS
            ).map((act) => (
              <button
                key={act.label}
                type="button"
                onClick={() => submitAiEdit(act.prompt)}
                className="px-2.5 py-1 rounded-full bg-[var(--bg-surface)] hover:bg-[var(--bg-surface-hover)] text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] transition"
              >
                {act.label}
              </button>
            ))}
            {!selectedText && !['markdown', 'md', 'text', 'txt', 'diff', 'chart'].includes(langLower) && (
              <select
                defaultValue=""
                onChange={(e) => {
                  const targetLang = e.target.value;
                  if (!targetLang) return;
                  submitAiEdit(`请将这份代码完整移植/改写为 ${targetLang} 语言，保持功能与边界条件一致`);
                  e.target.value = '';
                }}
                className="px-2 py-1 rounded-full bg-[var(--bg-surface)] text-[11px] text-[var(--text-secondary)] focus:outline-none cursor-pointer"
              >
                <option value="">Port to...</option>
                <option value="Python">Python</option>
                <option value="TypeScript">TypeScript</option>
                <option value="Go">Go</option>
                <option value="Java">Java</option>
                <option value="Rust">Rust</option>
                <option value="C++">C++</option>
              </select>
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submitAiEdit(aiPrompt);
            }}
            className="flex items-center gap-2"
          >
            <input
              type="text"
              value={aiPrompt}
              onChange={(e) => setAiPrompt(e.target.value)}
              placeholder="让 AI 协助修改当前 Canvas 内容..."
              className="flex-1 px-3 py-1.5 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-subtle)] text-xs focus:outline-none"
            />
            <button
              type="submit"
              disabled={!aiPrompt.trim()}
              className="p-1.5 rounded-full bg-[var(--accent-bg)] text-[var(--accent-fg)] disabled:opacity-30"
              title="发送给 AI 修改"
            >
              <Send className="w-3.5 h-3.5" />
            </button>
          </form>
        </div>
      )}
    </aside>
  );
};
