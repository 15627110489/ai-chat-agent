import { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Folder, FolderPlus, GitBranch, ListChecks, SearchCode, TestTubeDiagonal } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';
import type { ProjectGitSummary } from '../types';

const ideas = [
  { icon: SearchCode, label: '了解代码库', prompt: '梳理这个项目的目录结构、核心模块和启动流程，给我一份带文件路径的导览。' },
  { icon: ListChecks, label: '审查当前改动', prompt: '检查已暂存、未暂存和新增文件，按影响列出具体问题和验证建议。先不要修改代码。' },
  { icon: TestTubeDiagonal, label: '补充测试', prompt: '找出项目中尚未覆盖的关键逻辑，补充回归测试并运行，汇总测试结果。' },
];

export function TaskIdeas({ onChoose }: { onChoose: (prompt: string) => void }) {
  return (
    <div className="task-ideas">
      {ideas.map(({ icon: Icon, label, prompt }) => (
        <button key={label} type="button" onClick={() => onChoose(prompt)} title={prompt}>
          <Icon size={16} />{label}
        </button>
      ))}
    </div>
  );
}

interface WorkspaceProps {
  canChoose: boolean;
  onChoose: (id: string | null) => void;
  onCreate: () => void;
  onCommands: () => void;
  showCommands: boolean;
  git: ProjectGitSummary | null;
}

export function CodexWorkspace({ canChoose, onChoose, onCreate, onCommands, showCommands, git }: WorkspaceProps) {
  const { projects, activeSession, openSpecialTab } = useAppStore();
  const project = projects.find(p => p.id === activeSession?.project_id);
  const [open, setOpen] = useState(false);
  const menu = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e: PointerEvent) => {
      if (!menu.current?.contains(e.target as Node)) setOpen(false);
    };
    const escape = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open]);

  return (
    <div className="workspace-context">
      <div ref={menu} className="relative min-w-0">
        <button type="button" ref={trigger} aria-expanded={open} title={project?.workspace_path || '选择本地项目'}
          disabled={!canChoose && !project?.workspace_path}
          onClick={() => canChoose ? setOpen(!open) : openSpecialTab('files')}>
          <Folder size={15} /><span className="truncate">{project?.name || (canChoose ? '选择项目' : '未选择项目')}</span>
          {canChoose && <ChevronDown size={13} />}
        </button>
        {open && canChoose && (
          <div className="project-choices" aria-label="本地项目">
            <div className="px-2 py-1.5 text-[11px] text-[var(--text-muted)]">选择项目</div>
            {projects.map(p => (
              <button type="button" key={p.id} onClick={() => { setOpen(false); onChoose(p.id); }}>
                <Folder size={16} />
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{p.name}</span>
                  <span className="block truncate text-[11px] text-[var(--text-muted)]">{p.workspace_path || '未绑定目录'}</span>
                </span>
                {p.id === project?.id && <Check size={14} />}
              </button>
            ))}
            {project && <button type="button" onClick={() => {setOpen(false); onChoose(null);}}>移出当前项目</button>}
            <button type="button" onClick={() => {setOpen(false); onCreate();}}><FolderPlus size={16} />新建项目</button>
          </div>
        )}
      </div>
      {git?.is_git_repo && (
        <button type="button" className="min-w-0" title="查看 Git 变更" onClick={() => openSpecialTab('changes')}>
          <GitBranch size={14} /><span className="truncate">{git.branch}</span>
        </button>
      )}
      {showCommands && <button type="button" className="ml-auto" onClick={onCommands} title="查看斜杠命令"><kbd>/</kbd> 命令</button>}
    </div>
  );
}
