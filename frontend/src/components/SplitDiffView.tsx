import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ChevronDown, ChevronRight, ChevronsDownUp, ChevronsUpDown, Columns2, FileCode2,
  GitBranch, GitCommitHorizontal, GitCompare, Minus, Plus, RefreshCw, Rows3, Undo2, X,
} from 'lucide-react';
import hljs from 'highlight.js/lib/core';
import typescript from 'highlight.js/lib/languages/typescript';
import python from 'highlight.js/lib/languages/python';
import css from 'highlight.js/lib/languages/css';
import { api } from '../api/client';
import type { ProjectGitSummary, ReviewFile } from '../types';

interface SplitDiffViewProps {
  projectId: string | null;
  gitInfo: ProjectGitSummary | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onOpenFile: (path: string) => void;
  onComment: (text: string) => void;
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

function parseUnifiedDiffByFile(rawDiff: string): Record<string, DiffHunk[]> {
  const result: Record<string, DiffHunk[]> = Object.create(null);
  if (!rawDiff.trim()) return result;

  const sections = rawDiff.split(/^diff --git /m).slice(1);
  for (const sec of sections) {
    const lines = sec.split(/\r?\n/);
    const first = lines[0] || '';
    // Prefer patch headers: a directory like lib/ also contains the substring b/.
    const plus = lines.find(line => line.startsWith('+++ b/'));
    const minus = lines.find(line => line.startsWith('--- a/'));
    const filePath = (plus || minus)?.slice(6).replace(/\t$/, '') || first.match(/ b\/(.+)$/)?.[1];
    if (!filePath) continue;

    const hunks: DiffHunk[] = [];
    let current: DiffHunk | null = null;
    let oldLine = 0;
    let newLine = 0;

    for (const line of lines.slice(1)) {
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

hljs.registerLanguage('typescript', typescript);
hljs.registerLanguage('python', python);
hljs.registerLanguage('css', css);

const CodeText = React.memo(function CodeText({ path, text }: { path: string; text: string }) {
  const language = /\.[jt]sx?$/.test(path) ? 'typescript' : /\.py$/.test(path) ? 'python'
    : /\.css$/.test(path) ? 'css' : '';
  if (!language || text.length > 600 || !text.trim()) return <code>{text || ' '}</code>;
  // highlight.js escapes the source text before adding markup.
  return <code dangerouslySetInnerHTML={{ __html: hljs.highlight(text, {language, ignoreIllegals: true}).value }}/>;
});

type Scope = 'unstaged' | 'staged';
type Line = DiffHunk['lines'][number];

function Patch({ path, hunks, split, onComment }: {
  path: string;
  hunks: DiffHunk[];
  split: boolean;
  onComment: (text: string) => void;
}) {
  const [target, setTarget] = useState<string | null>(null);
  const [note, setNote] = useState('');
  const renderLine = (line: Line | undefined, key: string) => {
    if (!line) return <div className="code-gap"/>;
    const anchor = line.newNo ?? line.oldNo;
    const location = path + ':' + anchor + (line.newNo == null ? '（原文件）' : '');
    return (
      <div className="line-wrap">
        <div className={'code-line ' + line.type}>
          {(!split || line.oldNo !== undefined) && <span>{line.oldNo}</span>}
          {(!split || line.newNo !== undefined) && <span>{line.newNo}</span>}
          <b>{line.type === 'add' ? '+' : line.type === 'del' ? '−' : ''}</b>
          <CodeText text={line.text} path={path}/>
          <button type="button" className="add-comment" title={'评论 ' + location}
            onClick={() => { setNote(''); setTarget(key); }}><Plus size={13}/></button>
        </div>
        {target === key && (
          <form className="line-feedback" onSubmit={event => {
            event.preventDefault();
            if (!note.trim()) return;
            onComment(location + '  ' + note.trim());
            setNote('');
            setTarget(null);
          }}>
            <textarea autoFocus rows={2} placeholder="针对这一行提出修改意见" value={note}
              onChange={event => setNote(event.target.value)}
              onKeyDown={event => { if (event.key === 'Escape') setTarget(null); }}/>
            <div><button type="button" onClick={() => setTarget(null)}>取消</button>
            <button disabled={!note.trim()} className="solid">添加到对话</button></div>
          </form>
        )}
      </div>
    );
  };

  return <div className="code-patch">
    {hunks.map((h, hi) => (
      <div key={hi}>
        <div className="hunk-marker">{h.header}</div>
        {split ? buildSplitRows(h).map((row, i) => (
          <div className="code-pair" key={i}>
            {renderLine(row.left && { ...row.left, oldNo: row.left.lineNo }, hi + '-' + i + 'l')}
            {renderLine(row.right && { ...row.right, newNo: row.right.lineNo }, hi + '-' + i + 'r')}
          </div>
        )) : h.lines.map((line, i) => (
          <React.Fragment key={i}>{renderLine(line, hi + '-' + i)}</React.Fragment>
        ))}
      </div>
    ))}
  </div>;
}

function LazyPatch({ projectId, path, scope, isNew, split, onComment }: {
  scope: Scope; isNew: boolean;
  projectId: string; path: string; split: boolean; onComment: (text: string) => void;
}) {
  const [hunks, setHunks] = useState<DiffHunk[]>();
  const [message, setMessage] = useState('正在加载…');
  useEffect(() => {
    let active = true;
    api.getProjectFileDiff(projectId, path, scope).then(({ diff }) => {
      if (!active) return;
      const content = parseUnifiedDiffByFile(diff)[path];
      if (content?.length) setHunks(content);
      else setMessage(diff === '(binary)' ? '二进制文件' : '无文本差异');
    }).catch(() => { if (active) setMessage('无法读取文件。'); });
    return () => { active = false; };
  }, [projectId, path, scope]);
  return hunks ? <>{isNew && <div className="diff-note">新增文件预览 · 最多 400 行</div>}
    <Patch path={path} hunks={hunks} split={split} onComment={onComment}/></> :
    <p className="diff-note">{message}</p>;
}

export function SplitDiffView({ projectId, gitInfo, loading, onRefresh, onOpenFile, onComment }: SplitDiffViewProps) {
  const [scope, setScope] = useState<Scope>('unstaged');
  const [split, setSplit] = useState(false);
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({});
  const [filter, setFilter] = useState('');
  const [showList, setShowList] = useState(false);
  const [commit, setCommit] = useState(false);
  const [message, setMessage] = useState('');
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const [draftAdded, setDraftAdded] = useState(false);
  const listRef = useRef<HTMLDivElement>(null);
  const refs = useRef(new Map<string, HTMLElement>());
  const section = gitInfo?.scopes?.[scope];
  const staged = scope === 'staged';
  const files = section?.files ?? (gitInfo?.files ?? []).filter(f => f.staged === staged);
  const raw = section?.diff ?? gitInfo?.diff ?? '';
  const patches = useMemo(() => parseUnifiedDiffByFile(raw), [raw]);
  const adds = files.reduce((sum, f) => sum + (f.additions ?? 0), 0);
  const dels = files.reduce((sum, f) => sum + (f.deletions ?? 0), 0);
  const isFolded = (f: ReviewFile) => collapsed[f.path] ?? !patches[f.path]?.length;
  const anyOpen = files.some(f => !isFolded(f));
  const hasIndex = gitInfo?.scopes?.staged.files.length ?? gitInfo?.files?.some(f => f.staged);
  const sendNote = (text: string) => {
    onComment((staged ? '[已暂存] ' : '[未暂存] ') + text);
    setDraftAdded(true);
  };

  useEffect(() => {
    if (!showList) return;
    const close = (e: PointerEvent) => {
      if (!listRef.current?.contains(e.target as Node)) setShowList(false);
    };
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') setShowList(false); };
    document.addEventListener('pointerdown', close);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('pointerdown', close);
      document.removeEventListener('keydown', onKey);
    };
  }, [showList]);

  if (!projectId) return <p className="review-empty">选择项目后即可查看变更。</p>;
  if (!gitInfo && loading) return <p className="review-empty">正在读取 Git 变更…</p>;
  if (!gitInfo?.is_git_repo) return <div className="review-empty">未检测到 Git 仓库
    <button onClick={onRefresh}>重新检查</button></div>;

  const action = async (type: 'stage' | 'unstage' | 'revert' | 'commit', path?: string) => {
    if (busy || (type === 'commit' && (!hasIndex || !message.trim()))) return;
    if (type === 'revert' && !window.confirm('丢弃 ' + path + ' 的未暂存修改？此操作无法撤销。')) return;
    setBusy(true);
    setNotice('');
    try {
      await api.runProjectGitAction(projectId, { action:type, path, message:type === 'commit' ? message.trim() : undefined });
      if (type === 'commit') { setMessage(''); setCommit(false); }
      await onRefresh();
    } catch (err) {
      setNotice(err instanceof Error ? err.message : 'Git 操作失败');
    } finally { setBusy(false); }
  };

  return (
    <div className="review-pane">
      <div className="review-bar">
        <label className="scope-select">
          {staged ? '已暂存' : '未暂存'} <ChevronDown size={14}/>
          <select value={scope} aria-label="审查范围" onChange={e => {
            setScope(e.target.value as Scope);
            setCollapsed({});
            setShowList(false);
            setCommit(false);
            setNotice('');
          }}>
            <option value="unstaged">未暂存</option>
            <option value="staged">已暂存</option>
          </select>
        </label>
        <div ref={listRef} className="review-jump">
          <button onClick={() => { setFilter(''); setShowList(!showList); }} disabled={!files.length}
            title="跳转到文件" aria-expanded={showList}>{files.length} 个文件<ChevronDown size={13}/></button>
          {showList && (
            <div className="jump-list">
              <input aria-label="筛选变更文件" placeholder="筛选变更文件" value={filter} autoFocus
                onChange={e => setFilter(e.target.value)} />
              {files.filter(f => f.path.toLowerCase().includes(filter.toLowerCase())).map(f => (
                <button key={f.path} title={f.path} onClick={() => {
                  setCollapsed(prev => ({ ...prev, [f.path]: false }));
                  setShowList(false);
                  requestAnimationFrame(() => refs.current.get(f.path)?.scrollIntoView({block:'start'}));
                }}><FileCode2 size={14}/><span>{f.path}</span></button>
              ))}
            </div>
          )}
        </div>
        <span className="review-stats"><ins>+{adds}</ins> <del>−{dels}</del></span>
        <div className="flex-1"/>
        <button onClick={() => setCollapsed(Object.fromEntries(files.map(f => [f.path, anyOpen])))}
          title={anyOpen ? '全部折叠' : '全部展开'} disabled={!files.length}>
          {anyOpen ? <ChevronsDownUp size={16}/> : <ChevronsUpDown size={16}/>}
        </button>
        <button title={split ? '切换为单栏' : '切换为并排'} onClick={() => setSplit(!split)}>
          {split ? <Rows3 size={16}/> : <Columns2 size={16}/>}
        </button>
        <button title="刷新变更" onClick={onRefresh}><RefreshCw size={14} className={loading ? 'animate-spin' : ''}/></button>
        <button className="commit-trigger" title="提交暂存区" onClick={() => setCommit(!commit)}>
          <GitCommitHorizontal size={16}/><span>提交</span>
        </button>
      </div>
      {commit && (
        <form className="review-commit" onSubmit={e => { e.preventDefault(); void action('commit'); }}>
          <input placeholder={hasIndex ? '输入提交说明，仅提交暂存区' : '请先暂存文件'} autoFocus
            value={message} onChange={e => setMessage(e.target.value)}/>
          <button type="button" onClick={() => setCommit(false)}>取消</button>
          <button className="solid" disabled={!hasIndex || busy || !message.trim()}>提交</button>
        </form>
      )}
      {notice && <p role="alert" className="rail-alert">{notice}</p>}
      {draftAdded && <button className="draft-added" onClick={() => setDraftAdded(false)}>评论已添加到对话草稿，尚未发送 <X size={13}/></button>}
      {section?.truncated && <p className="diff-note">文件较多，展开文件可加载其余差异。</p>}
      <div className="review-scroll" key={scope}>
        {!files.length && <div className="review-empty"><GitCompare size={26}/>
          {staged ? '没有已暂存的更改' : '没有未暂存的更改'}
          <button onClick={() => {setScope(staged ? 'unstaged' : 'staged'); setCollapsed({});}}>
            {staged ? '查看未暂存的更改' : '查看已暂存的更改'}</button></div>}
        {files.map(file => {
          const { path } = file;
          const folded = isFolded(file);
          const dir = path.slice(0, path.lastIndexOf('/') + 1);
          const toggle = () => setCollapsed(prev => ({...prev, [path]: !folded}));
          return (
            <section className="review-file" key={path} ref={el => { if (el) refs.current.set(path, el); else refs.current.delete(path); }}>
              <header>
                <button onClick={toggle} aria-expanded={!folded} aria-label={(folded ? '展开 ' : '折叠 ') + path}>
                  {folded ? <ChevronRight size={15}/> : <ChevronDown size={15}/>}
                </button>
                <button className="file-link" title={path} onClick={() => onOpenFile(path)} disabled={file.status === 'D'}>
                  {dir && <span>{dir}</span>}<strong>{path.slice(dir.length)}</strong>
                </button>
                <button className="file-space" onClick={toggle} tabIndex={-1} aria-hidden="true" />
                {file.status === '??' ? <small>新增</small> :
                  <span className="review-stats"><ins>+{file.additions ?? 0}</ins> <del>−{file.deletions ?? 0}</del></span>}
                {!staged && file.status !== '??' &&
                  <button title="撤销未暂存的修改" disabled={busy} onClick={() => action('revert', path)}><Undo2 size={15}/></button>}
                <button title={staged ? '取消暂存' : '暂存文件'} disabled={busy} onClick={() => action(staged ? 'unstage' : 'stage', path)}>
                  {staged ? <Minus size={16}/> : <Plus size={16}/>}
                </button>
              </header>
              {!folded && (file.status === '??' || (section?.truncated && !patches[path] && !file.binary)
                ? <LazyPatch projectId={projectId} path={path} split={split} isNew={file.status === '??'} scope={scope} onComment={sendNote}/>
                : patches[path]?.length
                  ? <Patch path={path} hunks={patches[path]} split={split} onComment={sendNote}/>
                  : <p className="diff-note">{file.binary ? '二进制文件' : '暂无可显示的文本差异'}</p>)}
            </section>
          );
        })}
      </div>
      <footer><GitBranch size={13}/><span>{gitInfo.branch}</span>
        <span className="ml-auto">悬停在代码行上添加评论</span>
      </footer>
    </div>
  );
}
