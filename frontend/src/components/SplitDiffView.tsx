import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown,
  ChevronRight,
  ChevronsDownUp,
  ChevronsUpDown,
  Columns2,
  FileCode2,
  GitBranch,
  GitCommitHorizontal,
  GitCompare,
  Loader2,
  Minus,
  Plus,
  RefreshCw,
  Rows3,
  Sparkles,
  Undo2,
  X,
} from 'lucide-react';
import hljs from 'highlight.js/lib/core';
import typescript from 'highlight.js/lib/languages/typescript';
import javascript from 'highlight.js/lib/languages/javascript';
import python from 'highlight.js/lib/languages/python';
import css from 'highlight.js/lib/languages/css';
import json from 'highlight.js/lib/languages/json';
import xml from 'highlight.js/lib/languages/xml';
import bash from 'highlight.js/lib/languages/bash';
import markdown from 'highlight.js/lib/languages/markdown';
import yaml from 'highlight.js/lib/languages/yaml';
import rust from 'highlight.js/lib/languages/rust';
import go from 'highlight.js/lib/languages/go';
import sql from 'highlight.js/lib/languages/sql';
import { api } from '../api/client';
import type { ProjectGitSummary, ReviewFile } from '../types';

hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('javascript', javascript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('css', css);
hljs.registerLanguage('json', json);
hljs.registerLanguage('xml', xml);
hljs.registerLanguage('bash', bash);
hljs.registerLanguage('markdown', markdown);
hljs.registerLanguage('yaml', yaml);
hljs.registerLanguage('rust', rust);
hljs.registerLanguage('go', go);
hljs.registerLanguage('sql', sql);

interface SplitDiffViewProps {
  projectId: string | null;
  gitInfo: ProjectGitSummary | null;
  loading: boolean;
  fileRevision?: number;
  onRefresh: () => Promise<void>;
  onOpenFile: (path: string) => void;
  onComment: (text: string) => void;
  onOpenReview?: (markdown: string, title?: string) => void;
}

interface DiffHunk {
  header: string;
  oldStart: number;
  newStart: number;
  lines: { type: 'ctx' | 'del' | 'add'; text: string; oldNo?: number; newNo?: number }[];
}

interface SplitRow {
  left?: { lineNo?: number; text: string; type: 'ctx' | 'del' };
  right?: { lineNo?: number; text: string; type: 'ctx' | 'add' };
}

interface InlineSegment {
  text: string;
  changed: boolean;
}

type Scope = 'all' | 'unstaged' | 'staged';
type Line = DiffHunk['lines'][number];

function unquoteGitPath(raw: string): string {
  let s = raw.trim();
  if (s.startsWith('"') && s.endsWith('"')) {
    s = s
      .slice(1, -1)
      .replace(/\\"/g, '"')
      .replace(/\\t/g, '\t')
      .replace(/\\\\/g, '\\');
  }
  if (s.startsWith('a/') || s.startsWith('b/')) {
    s = s.slice(2);
  }
  return s;
}

function parseUnifiedDiffByFile(rawDiff: string): Record<string, DiffHunk[]> {
  const result: Record<string, DiffHunk[]> = Object.create(null);
  if (!rawDiff.trim()) return result;

  const sections = rawDiff.split(/^diff --git /m).slice(1);
  for (const sec of sections) {
    const lines = sec.split(/\r?\n/);
    const first = lines[0] || '';
    const firstHunkIdx = lines.findIndex((l) => l.startsWith('@@ '));
    const headerLines = firstHunkIdx >= 0 ? lines.slice(1, firstHunkIdx) : lines.slice(1);

    // Only read +++ / --- headers BEFORE the first @@ hunk so content lines never confuse path parsing.
    let plusPath: string | null = null;
    let minusPath: string | null = null;
    for (const hline of headerLines) {
      if (hline.startsWith('+++ ') && !hline.startsWith('+++ /dev/null')) {
        plusPath = unquoteGitPath(hline.slice(4).replace(/\t$/, ''));
      } else if (hline.startsWith('--- ') && !hline.startsWith('--- /dev/null')) {
        minusPath = unquoteGitPath(hline.slice(4).replace(/\t$/, ''));
      }
    }
    const filePath =
      plusPath ||
      minusPath ||
      unquoteGitPath(first.match(/ ("?b\/.+)$/)?.[1] || '');
    if (!filePath) continue;

    const hunks: DiffHunk[] = [];
    let current: DiffHunk | null = null;
    let oldLine = 0;
    let newLine = 0;

    const bodyLines = firstHunkIdx >= 0 ? lines.slice(firstHunkIdx) : [];
    for (const line of bodyLines) {
      const hm = line.match(/^@@ -(\d+)(?:,\d+)? \+(\d+)(?:,\d+)? @@/);
      if (hm) {
        oldLine = Number(hm[1]);
        newLine = Number(hm[2]);
        current = { header: line, oldStart: oldLine, newStart: newLine, lines: [] };
        hunks.push(current);
        continue;
      }
      if (!current) continue;
      if (line.startsWith('+')) {
        current.lines.push({ type: 'add', text: line.slice(1), newNo: newLine++ });
      } else if (line.startsWith('-')) {
        current.lines.push({ type: 'del', text: line.slice(1), oldNo: oldLine++ });
      } else if (line.startsWith(' ')) {
        current.lines.push({
          type: 'ctx',
          text: line.slice(1),
          oldNo: oldLine++,
          newNo: newLine++,
        });
      }
    }
    if (hunks.length > 0) {
      const previous = result[filePath];
      if (previous) {
        previous[0].header = '已暂存 · ' + previous[0].header;
        hunks[0].header = '未暂存 · ' + hunks[0].header;
      }
      result[filePath] = [...(previous || []), ...hunks];
    }
  }
  return result;
}

function tokenizeLine(text: string): string[] {
  return text.match(/[A-Za-z0-9_]+|[\u4e00-\u9fff]|\s+|[^\sA-Za-z0-9_\u4e00-\u9fff]/g) || [];
}

function mergeSegments(segs: InlineSegment[]): InlineSegment[] {
  const out: InlineSegment[] = [];
  for (const s of segs) {
    if (!s.text) continue;
    const last = out[out.length - 1];
    if (last && last.changed === s.changed) last.text += s.text;
    else out.push({ ...s });
  }
  return out;
}

function computeInlineDiff(
  oldText: string,
  newText: string
): { oldSegs: InlineSegment[]; newSegs: InlineSegment[] } | null {
  if (oldText === newText || oldText.length > 400 || newText.length > 400) return null;
  const a = tokenizeLine(oldText);
  const b = tokenizeLine(newText);
  if (a.length * b.length > 16000) return null;

  const m = a.length;
  const n = b.length;
  const dp: number[][] = Array.from({ length: m + 1 }, () => new Array(n + 1).fill(0));
  for (let i = m - 1; i >= 0; i--) {
    for (let j = n - 1; j >= 0; j--) {
      dp[i][j] = a[i] === b[j] ? 1 + dp[i + 1][j + 1] : Math.max(dp[i + 1][j], dp[i][j + 1]);
    }
  }

  const oldSegs: InlineSegment[] = [];
  const newSegs: InlineSegment[] = [];
  let i = 0;
  let j = 0;
  while (i < m && j < n) {
    if (a[i] === b[j]) {
      oldSegs.push({ text: a[i], changed: false });
      newSegs.push({ text: b[j], changed: false });
      i++;
      j++;
    } else if (dp[i + 1][j] >= dp[i][j + 1]) {
      oldSegs.push({ text: a[i], changed: true });
      i++;
    } else {
      newSegs.push({ text: b[j], changed: true });
      j++;
    }
  }
  while (i < m) oldSegs.push({ text: a[i++], changed: true });
  while (j < n) newSegs.push({ text: b[j++], changed: true });

  return { oldSegs: mergeSegments(oldSegs), newSegs: mergeSegments(newSegs) };
}

function buildSplitRows(hunk: DiffHunk): SplitRow[] {
  const rows: SplitRow[] = [];
  let i = 0;
  while (i < hunk.lines.length) {
    const item = hunk.lines[i];
    if (item.type === 'ctx') {
      rows.push({
        left: { lineNo: item.oldNo, text: item.text, type: 'ctx' },
        right: { lineNo: item.newNo, text: item.text, type: 'ctx' },
      });
      i += 1;
    } else if (item.type === 'del') {
      const dels: typeof hunk.lines = [];
      while (i < hunk.lines.length && hunk.lines[i].type === 'del') {
        dels.push(hunk.lines[i]);
        i += 1;
      }
      const adds: typeof hunk.lines = [];
      while (i < hunk.lines.length && hunk.lines[i].type === 'add') {
        adds.push(hunk.lines[i]);
        i += 1;
      }
      const maxLen = Math.max(dels.length, adds.length);
      for (let k = 0; k < maxLen; k++) {
        rows.push({
          left: dels[k] ? { lineNo: dels[k].oldNo, text: dels[k].text, type: 'del' } : undefined,
          right: adds[k] ? { lineNo: adds[k].newNo, text: adds[k].text, type: 'add' } : undefined,
        });
      }
    } else {
      rows.push({
        left: undefined,
        right: { lineNo: item.newNo, text: item.text, type: 'add' },
      });
      i += 1;
    }
  }
  return rows;
}

function detectLanguage(path: string): string {
  const lower = path.toLowerCase();
  if (/\.(ts|tsx|mts|cts)$/.test(lower)) return 'typescript';
  if (/\.(js|jsx|mjs|cjs)$/.test(lower)) return 'javascript';
  if (/\.py$/.test(lower)) return 'python';
  if (/\.(css|scss|less)$/.test(lower)) return 'css';
  if (/\.json$/.test(lower)) return 'json';
  if (/\.(html?|xml|svg)$/.test(lower)) return 'xml';
  if (/\.(sh|bash|zsh)$/.test(lower)) return 'bash';
  if (/\.(md|markdown)$/.test(lower)) return 'markdown';
  if (/\.ya?ml$/.test(lower)) return 'yaml';
  if (/\.rs$/.test(lower)) return 'rust';
  if (/\.go$/.test(lower)) return 'go';
  if (/\.sql$/.test(lower)) return 'sql';
  return '';
}

const CodeText = React.memo(function CodeText({
  path,
  text,
  segments,
  markClass,
}: {
  path: string;
  text: string;
  segments?: InlineSegment[];
  markClass?: string;
}) {
  if (segments && markClass) {
    return (
      <code>
        {segments.map((seg, idx) =>
          seg.changed ? (
            <mark key={idx} className={markClass}>
              {seg.text}
            </mark>
          ) : (
            <React.Fragment key={idx}>{seg.text}</React.Fragment>
          )
        )}
      </code>
    );
  }
  const language = detectLanguage(path);
  if (!language || text.length > 600 || !text.trim()) return <code>{text || ' '}</code>;
  // highlight.js escapes the source text before adding markup.
  return (
    <code
      dangerouslySetInnerHTML={{
        __html: hljs.highlight(text, { language, ignoreIllegals: true }).value,
      }}
    />
  );
});

function statusBadge(status: string): { label: string; cls: string } | null {
  if (status === '??' || status === 'A') return { label: '新增', cls: 'status-badge status-add' };
  if (status === 'D') return { label: '删除', cls: 'status-badge status-del' };
  if (status === 'MM' || status === 'AM') return { label: '部分暂存', cls: 'status-badge status-mod' };
  if (status === 'M') return { label: '修改', cls: 'status-badge status-mod' };
  return null;
}

function Patch({
  path,
  hunks,
  split,
  onComment,
}: {
  path: string;
  hunks: DiffHunk[];
  split: boolean;
  onComment: (text: string) => void;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const [note, setNote] = useState('');

  const renderLine = (
    line: Line | undefined,
    key: string,
    segments?: InlineSegment[],
    markClass?: string
  ) => {
    if (!line) return <div className="code-gap" />;
    const anchor = line.newNo ?? line.oldNo;
    const location = path + ':' + anchor + (line.newNo == null ? '（原文件）' : '');
    return (
      <div className="line-wrap">
        <div className={'code-line ' + line.type}>
          {(!split || line.oldNo !== undefined) && <span>{line.oldNo}</span>}
          {(!split || line.newNo !== undefined) && <span>{line.newNo}</span>}
          <b>{line.type === 'add' ? '+' : line.type === 'del' ? '−' : ''}</b>
          <CodeText text={line.text} path={path} segments={segments} markClass={markClass} />
          <button
            type="button"
            className="add-comment"
            title={'评论 ' + location}
            onClick={() => {
              setNote('');
              setTarget(key);
            }}
          >
            <Plus size={13} />
          </button>
        </div>
        {target === key && (
          <form
            className="line-feedback"
            onSubmit={(event) => {
              event.preventDefault();
              if (!note.trim()) return;
              onComment(location + '  ' + note.trim());
              setNote('');
              setTarget(null);
            }}
          >
            <textarea
              autoFocus
              rows={2}
              placeholder="针对这一行提出修改意见（Ctrl+Enter 添加）"
              value={note}
              onChange={(event) => setNote(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Escape') setTarget(null);
                if ((event.ctrlKey || event.metaKey) && event.key === 'Enter' && note.trim()) {
                  event.preventDefault();
                  onComment(location + '  ' + note.trim());
                  setNote('');
                  setTarget(null);
                }
              }}
            />
            <div>
              <button type="button" onClick={() => setTarget(null)}>
                取消
              </button>
              <button disabled={!note.trim()} className="solid">
                添加到对话
              </button>
            </div>
          </form>
        )}
      </div>
    );
  };

  return (
    <div className="code-patch">
      {hunks.map((h, hi) => {
        if (split) {
          return (
            <div key={hi}>
              <div className="hunk-marker">{h.header}</div>
              {buildSplitRows(h).map((row, i) => {
                const pairDiff =
                  row.left && row.right
                    ? computeInlineDiff(row.left.text, row.right.text)
                    : null;
                return (
                  <div className="code-pair" key={i}>
                    {renderLine(
                      row.left && { ...row.left, oldNo: row.left.lineNo },
                      `${hi}-${i}l`,
                      pairDiff?.oldSegs,
                      'diff-word-del'
                    )}
                    {renderLine(
                      row.right && { ...row.right, newNo: row.right.lineNo },
                      `${hi}-${i}r`,
                      pairDiff?.newSegs,
                      'diff-word-add'
                    )}
                  </div>
                );
              })}
            </div>
          );
        }

        // Unified mode: pair contiguous del + add blocks for word-level highlights
        const inlineMap = new Map<number, { segs: InlineSegment[]; cls: string }>();
        let idx = 0;
        while (idx < h.lines.length) {
          if (h.lines[idx].type === 'del') {
            const delStart = idx;
            while (idx < h.lines.length && h.lines[idx].type === 'del') idx++;
            const addStart = idx;
            while (idx < h.lines.length && h.lines[idx].type === 'add') idx++;
            const pairCount = Math.min(addStart - delStart, idx - addStart);
            for (let k = 0; k < pairCount; k++) {
              const pairDiff = computeInlineDiff(
                h.lines[delStart + k].text,
                h.lines[addStart + k].text
              );
              if (pairDiff) {
                inlineMap.set(delStart + k, { segs: pairDiff.oldSegs, cls: 'diff-word-del' });
                inlineMap.set(addStart + k, { segs: pairDiff.newSegs, cls: 'diff-word-add' });
              }
            }
          } else {
            idx++;
          }
        }

        return (
          <div key={hi}>
            <div className="hunk-marker">{h.header}</div>
            {h.lines.map((line, i) => {
              const inline = inlineMap.get(i);
              return (
                <React.Fragment key={i}>
                  {renderLine(line, `${hi}-${i}`, inline?.segs, inline?.cls)}
                </React.Fragment>
              );
            })}
          </div>
        );
      })}
    </div>
  );
}

function LazyPatch({
  projectId,
  path,
  scope,
  isNew,
  revision,
  split,
  onComment,
}: {
  scope: Scope;
  isNew: boolean;
  revision: string;
  projectId: string;
  path: string;
  split: boolean;
  onComment: (text: string) => void;
}) {
  const [hunks, setHunks] = useState<DiffHunk[]>();
  const [message, setMessage] = useState('正在加载…');
  useEffect(() => {
    let active = true;
    setMessage('正在加载…');
    api
      .getProjectFileDiff(projectId, path, scope)
      .then(({ diff }) => {
        if (!active) return;
        const parsed = parseUnifiedDiffByFile(diff);
        const content = parsed[path] || Object.values(parsed)[0];
        if (content?.length) setHunks(content);
        else {
          setHunks(undefined);
          setMessage(
            diff === '(binary)' ? '二进制文件' : diff === '(empty file)' ? '空文件' : '无文本差异'
          );
        }
      })
      .catch(() => {
        if (active) setMessage('无法读取文件。');
      });
    return () => {
      active = false;
    };
  }, [projectId, path, scope, revision]);
  return hunks ? (
    <>
      {isNew && <div className="diff-note">新增文件预览 · 最多 400 行</div>}
      <Patch path={path} hunks={hunks} split={split} onComment={onComment} />
    </>
  ) : (
    <p className="diff-note">{message}</p>
  );
}

export function SplitDiffView({
  projectId,
  gitInfo,
  loading,
  fileRevision = 0,
  onRefresh,
  onOpenFile,
  onComment,
  onOpenReview,
}: SplitDiffViewProps) {
  const [scope, setScope] = useState<Scope>('all');
  const [split, setSplit] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState('');
  const [showList, setShowList] = useState(false);
  const [commit, setCommit] = useState(false);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [reviewing, setReviewing] = useState(false);
  const [draftAdded, setDraftAdded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, HTMLElement>());

  const effectiveScope: Scope = scope === 'all' && !gitInfo?.scopes?.all ? 'unstaged' : scope;
  const section = gitInfo?.scopes?.[effectiveScope];
  const staged = effectiveScope === 'staged';
  const isAll = effectiveScope === 'all';
  const files =
    section?.files ??
    (isAll
      ? gitInfo?.files ?? []
      : (gitInfo?.files ?? []).filter((f) => f.staged === staged));
  const raw = section?.diff ?? gitInfo?.diff ?? '';
  const patches = useMemo(() => parseUnifiedDiffByFile(raw), [raw]);

  const allCount = gitInfo?.scopes?.all?.files.length ?? gitInfo?.files?.length ?? 0;
  const unstagedCount =
    gitInfo?.scopes?.unstaged?.files.length ??
    (gitInfo?.files ?? []).filter((f) => !f.staged).length;
  const stagedCount =
    gitInfo?.scopes?.staged?.files.length ??
    (gitInfo?.files ?? []).filter((f) => f.staged).length;

  const adds = files.reduce((sum, f) => sum + (f.additions ?? 0), 0);
  const dels = files.reduce((sum, f) => sum + (f.deletions ?? 0), 0);
  const isFolded = (f: ReviewFile) => collapsed[f.path] ?? !patches[f.path]?.length;
  const anyOpen = files.some((f) => !isFolded(f));
  const hasIndex = stagedCount > 0;
  const scopeLabel = isAll ? '全部变更' : staged ? '已暂存' : '未暂存';
  const sendNote = (text: string) => {
    onComment(`[${scopeLabel}] ${text}`);
    setDraftAdded(true);
  };

  useEffect(() => {
    if (!showList) return;
    const close = (e: PointerEvent) => {
      if (!listRef.current?.contains(e.target as Node)) setShowList(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setShowList(false);
    };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [showList]);

  if (!projectId) return <p className="review-empty">选择项目后即可查看变更。</p>;
  if (!gitInfo && loading) return <p className="review-empty">正在读取 Git 变更…</p>;
  if (!gitInfo?.is_git_repo)
    return (
      <div className="review-empty">
        未检测到 Git 仓库
        <button onClick={onRefresh}>重新检查</button>
      </div>
    );

  const action = async (type: 'stage' | 'unstage' | 'revert' | 'commit', path?: string) => {
    if (busy || (type === 'commit' && (!hasIndex || !message.trim()))) return;
    if (
      type === 'revert' &&
      !window.confirm(`丢弃 ${path} 的未暂存修改？此操作无法撤销。`)
    )
      return;
    setBusy(true);
    setNotice('');
    try {
      await api.runProjectGitAction(projectId, {
        action: type,
        path,
        message: type === 'commit' ? message.trim() : undefined,
      });
      if (type === 'commit') {
        setMessage('');
        setCommit(false);
      }
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Git 操作失败');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoReview = async () => {
    if (reviewing || !projectId) return;
    setReviewing(true);
    setNotice('');
    try {
      const res = await api.autoReviewProject(projectId);
      if (res.ok === false) {
        setNotice(res.error || 'AI 审查失败');
      } else {
        const header = res.model
          ? `> 审查模型：\`${res.model}\` · 覆盖文件：${res.reviewed_files}/${res.total_files ?? res.reviewed_files}${res.truncated ? '（Diff 已截断）' : ''}\n\n`
          : '';
        onOpenReview?.(`${header}${res.report_markdown}`, `AI Review (${res.branch})`);
      }
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'AI 审查请求失败');
    } finally {
      setReviewing(false);
    }
  };

  const canStageAll = !staged && unstagedCount > 0;
  const canUnstageAll = staged && stagedCount > 0;

  return (
    <div className="review-pane">
      <div className="review-bar">
        <label className="scope-select">
          {scopeLabel} <ChevronDown size={14} />
          <select
            value={effectiveScope}
            aria-label="审查范围"
            onChange={(e) => {
              setScope(e.target.value as Scope);
              setCollapsed({});
              setShowList(false);
              setCommit(false);
              setNotice('');
            }}
          >
            {gitInfo.scopes?.all && <option value="all">全部变更 ({allCount})</option>}
            <option value="unstaged">未暂存 ({unstagedCount})</option>
            <option value="staged">已暂存 ({stagedCount})</option>
          </select>
        </label>
        <div ref={listRef} className="review-jump">
          <button
            onClick={() => {
              setFilter('');
              setShowList(!showList);
            }}
            disabled={!files.length}
            title="跳转到文件"
            aria-expanded={showList}
          >
            {files.length} 个文件
            <ChevronDown size={13} />
          </button>
          {showList && (
            <div className="jump-list">
              <input
                aria-label="筛选变更文件"
                placeholder="筛选变更文件"
                value={filter}
                autoFocus
                onChange={(e) => setFilter(e.target.value)}
              />
              {files
                .filter((f) => f.path.toLowerCase().includes(filter.toLowerCase()))
                .map((f) => (
                  <button
                    key={f.path}
                    title={f.path}
                    onClick={() => {
                      setCollapsed((prev) => ({ ...prev, [f.path]: false }));
                      setShowList(false);
                      requestAnimationFrame(() =>
                        refs.current.get(f.path)?.scrollIntoView({ block: 'start' })
                      );
                    }}
                  >
                    <FileCode2 size={14} />
                    <span>{f.path}</span>
                  </button>
                ))}
            </div>
          )}
        </div>
        <span className="review-stats">
          <ins>+{adds}</ins> <del>−{dels}</del>
        </span>
        <div className="flex-1" />
        {canStageAll && (
          <button
            title="全部暂存"
            disabled={busy}
            onClick={() => void action('stage')}
          >
            <Plus size={14} />
          </button>
        )}
        {canUnstageAll && (
          <button
            title="全部取消暂存"
            disabled={busy}
            onClick={() => void action('unstage')}
          >
            <Minus size={14} />
          </button>
        )}
        <button
          title="AI 自动代码审查"
          disabled={reviewing || !allCount}
          onClick={() => void handleAutoReview()}
        >
          {reviewing ? <Loader2 size={14} className="animate-spin" /> : <Sparkles size={14} />}
        </button>
        <button
          onClick={() => setCollapsed(Object.fromEntries(files.map((f) => [f.path, anyOpen])))}
          title={anyOpen ? '全部折叠' : '全部展开'}
          disabled={!files.length}
        >
          {anyOpen ? <ChevronsDownUp size={16} /> : <ChevronsUpDown size={16} />}
        </button>
        <button
          title={split ? '切换为单栏' : '切换为并排'}
          onClick={() => setSplit(!split)}
        >
          {split ? <Rows3 size={16} /> : <Columns2 size={16} />}
        </button>
        <button title="刷新变更" onClick={onRefresh}>
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} />
        </button>
        <button
          className="commit-trigger"
          title="提交暂存区"
          onClick={() => setCommit(!commit)}
        >
          <GitCommitHorizontal size={16} />
          <span>提交</span>
        </button>
      </div>
      {commit && (
        <form
          className="review-commit"
          onSubmit={(e) => {
            e.preventDefault();
            void action('commit');
          }}
        >
          <input
            placeholder={hasIndex ? `输入提交说明（提交已暂存的 ${stagedCount} 个文件）` : '请先暂存文件'}
            autoFocus
            value={message}
            onChange={(e) => setMessage(e.target.value)}
          />
          <button type="button" onClick={() => setCommit(false)}>
            取消
          </button>
          <button className="solid" disabled={!hasIndex || busy || !message.trim()}>
            提交
          </button>
        </form>
      )}
      {notice && (
        <p role="alert" className="rail-alert">
          {notice}
        </p>
      )}
      {draftAdded && (
        <button className="draft-added" onClick={() => setDraftAdded(false)}>
          评论已添加到对话草稿，尚未发送 <X size={13} />
        </button>
      )}
      {section?.truncated && (
        <p className="diff-note">文件较多，展开文件可加载其余差异。</p>
      )}
      <div className="review-scroll" key={effectiveScope}>
        {!files.length && (
          <div className="review-empty">
            <GitCompare size={26} />
            {isAll
              ? '工作区干净，暂无未提交改动'
              : staged
                ? '没有已暂存的更改'
                : '没有未暂存的更改'}
            {!isAll && (
              <button
                onClick={() => {
                  setScope(staged ? 'unstaged' : 'staged');
                  setCollapsed({});
                }}
              >
                {staged ? '查看未暂存的更改' : '查看已暂存的更改'}
              </button>
            )}
          </div>
        )}
        {files.map((file) => {
          const { path } = file;
          const folded = isFolded(file);
          const dir = path.slice(0, path.lastIndexOf('/') + 1);
          const badge = statusBadge(file.status);
          const toggle = () => setCollapsed((prev) => ({ ...prev, [path]: !folded }));
          const revision = `${fileRevision}:${file.status}:${file.additions ?? 0}:${file.deletions ?? 0}:${file.staged ? 1 : 0}`;
          const fileIsStaged = staged || (isAll && file.staged && !file.status.endsWith('M') && file.status !== '??');
          return (
            <section
              className="review-file"
              key={path}
              ref={(el) => {
                if (el) refs.current.set(path, el);
                else refs.current.delete(path);
              }}
            >
              <header>
                <button
                  onClick={toggle}
                  aria-expanded={!folded}
                  aria-label={(folded ? '展开 ' : '折叠 ') + path}
                >
                  {folded ? <ChevronRight size={15} /> : <ChevronDown size={15} />}
                </button>
                <button
                  className="file-link"
                  title={path}
                  onClick={() => onOpenFile(path)}
                  disabled={file.status === 'D'}
                >
                  {dir && <span>{dir}</span>}
                  <strong>{path.slice(dir.length)}</strong>
                </button>
                <button
                  className="file-space"
                  onClick={toggle}
                  tabIndex={-1}
                  aria-hidden="true"
                />
                {badge && <span className={badge.cls}>{badge.label}</span>}
                {!file.binary && (
                  <span className="review-stats">
                    <ins>+{file.additions ?? 0}</ins>{' '}
                    {file.status !== '??' && <del>−{file.deletions ?? 0}</del>}
                  </span>
                )}
                {!staged && file.status !== '??' && (
                  <button
                    title="撤销未暂存的修改"
                    disabled={busy}
                    onClick={() => void action('revert', path)}
                  >
                    <Undo2 size={15} />
                  </button>
                )}
                <button
                  title={fileIsStaged ? '取消暂存' : '暂存文件'}
                  disabled={busy}
                  onClick={() => void action(fileIsStaged ? 'unstage' : 'stage', path)}
                >
                  {fileIsStaged ? <Minus size={16} /> : <Plus size={16} />}
                </button>
              </header>
              {!folded &&
                (file.binary ? (
                  <p className="diff-note">二进制文件</p>
                ) : patches[path]?.length ? (
                  <Patch path={path} hunks={patches[path]} split={split} onComment={sendNote} />
                ) : (
                  <LazyPatch
                    projectId={projectId}
                    path={path}
                    split={split}
                    isNew={file.status === '??' || file.status === 'A'}
                    scope={effectiveScope}
                    revision={revision}
                    onComment={sendNote}
                  />
                ))}
            </section>
          );
        })}
      </div>
      <footer>
        <GitBranch size={13} />
        <span>{gitInfo.branch}</span>
        <span className="ml-auto">悬停在代码行上添加评论</span>
      </footer>
    </div>
  );
}
