import type { MemoryCategory } from '@app/contracts';
import { Pin, PinOff, Trash2 } from 'lucide-react';
import { useEffect, useState } from 'react';
import { countPinnedMemories, MEMORY_CATEGORY_LABELS, useMemoryStore } from '../store';

export function MemorySettingsTab() {
  const { memories, loading, error, loadMemories, createMemory, updateMemory, deleteMemory } =
    useMemoryStore();
  const [content, setContent] = useState('');
  const [category, setCategory] = useState<MemoryCategory>('preference');
  const [isPinned, setIsPinned] = useState(true);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editDraft, setEditDraft] = useState('');

  useEffect(() => {
    void loadMemories();
  }, [loadMemories]);

  const handleAdd = async () => {
    if (!content.trim()) {
      return;
    }
    await createMemory({
      content: content.trim(),
      category,
      project_id: null,
      is_pinned: isPinned,
    });
    setContent('');
  };

  const handleSaveEdit = async (id: string) => {
    if (!editDraft.trim()) {
      return;
    }
    await updateMemory(id, { content: editDraft.trim() });
    setEditingId(null);
    setEditDraft('');
  };

  const pinnedCount = countPinnedMemories(memories);
  const inputClass =
    'w-full rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2.5 py-1.5 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-tertiary)] outline-none focus:border-[var(--border-strong)]';

  return (
    <div data-testid="memory-settings-tab" className="space-y-3 text-xs">
      <div className="flex items-center justify-between text-[var(--text-secondary)]">
        <span>置顶记忆将以 Priority 20 前缀注入（最多 15 条；临时对话自动跳过）</span>
        <span className="tabular-nums font-mono text-[11px] text-[var(--text-tertiary)]">
          已置顶 {pinnedCount} / 15
        </span>
      </div>

      {error ? (
        <div className="rounded-[var(--radius-sm)] border border-[var(--status-danger)] bg-[var(--diff-del-bg)] px-3 py-2 text-[var(--diff-del-text)]">
          {error}
        </div>
      ) : null}

      <div className="space-y-2 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-3">
        <textarea
          data-testid="memory-content-input"
          value={content}
          onChange={(e) => setContent(e.target.value)}
          rows={2}
          placeholder="记录希望 AI 长期记住的偏好、事实、约束或工作流…"
          className={inputClass}
        />
        <div className="flex flex-wrap items-center gap-2">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as MemoryCategory)}
            aria-label="记忆分类"
            className="rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-2 py-1 text-xs text-[var(--text-primary)] outline-none"
          >
            {(Object.keys(MEMORY_CATEGORY_LABELS) as MemoryCategory[]).map((key) => (
              <option key={key} value={key}>
                {MEMORY_CATEGORY_LABELS[key]}
              </option>
            ))}
          </select>
          <label className="flex items-center gap-1.5 text-[var(--text-secondary)]">
            <input
              type="checkbox"
              checked={isPinned}
              onChange={(e) => setIsPinned(e.target.checked)}
            />
            <span>置顶注入</span>
          </label>
          <button
            type="button"
            data-testid="memory-add-btn"
            onClick={() => void handleAdd()}
            className="ml-auto rounded-[var(--radius-sm)] bg-[var(--accent-primary)] px-3 py-1 font-medium text-[var(--text-inverse)] hover:bg-[var(--accent-primary-hover)]"
          >
            添加记忆
          </button>
        </div>
      </div>

      {loading ? (
        <div className="py-4 text-center text-[var(--text-tertiary)]">加载中…</div>
      ) : memories.length === 0 ? (
        <div className="py-4 text-center text-[var(--text-tertiary)]">暂无长期记忆</div>
      ) : (
        <div className="space-y-2">
          {memories.map((item) => (
            <div
              key={item.id}
              data-testid="memory-item"
              className="rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3 py-2"
            >
              {editingId === item.id ? (
                <div className="space-y-2">
                  <textarea
                    value={editDraft}
                    onChange={(e) => setEditDraft(e.target.value)}
                    rows={2}
                    className={inputClass}
                  />
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => void handleSaveEdit(item.id)}
                      className="rounded-[var(--radius-xs)] bg-[var(--accent-primary)] px-2.5 py-1 text-[var(--text-inverse)]"
                    >
                      保存
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingId(null)}
                      className="rounded-[var(--radius-xs)] border border-[var(--border-default)] px-2.5 py-1 text-[var(--text-secondary)]"
                    >
                      取消
                    </button>
                  </div>
                </div>
              ) : (
                <div className="flex items-start gap-2">
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center gap-1.5">
                      <span className="rounded-[var(--radius-xs)] bg-[var(--bg-surface-active)] px-1.5 py-0.5 text-[10px] text-[var(--text-secondary)]">
                        {MEMORY_CATEGORY_LABELS[item.category]}
                      </span>
                      {item.project_id ? (
                        <span className="rounded-[var(--radius-xs)] bg-[var(--accent-codex-subtle)] px-1.5 py-0.5 text-[10px] text-[var(--accent-codex)]">
                          项目专属
                        </span>
                      ) : null}
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setEditingId(item.id);
                        setEditDraft(item.content);
                      }}
                      className="block w-full text-left whitespace-pre-wrap text-[var(--text-primary)] hover:underline"
                    >
                      {item.content}
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => void updateMemory(item.id, { is_pinned: !item.is_pinned })}
                    title={item.is_pinned ? '取消置顶' : '置顶注入'}
                    className={`rounded-[var(--radius-xs)] p-1 hover:bg-[var(--bg-surface-hover)] ${
                      item.is_pinned ? 'text-[var(--accent-codex)]' : 'text-[var(--text-tertiary)]'
                    }`}
                  >
                    {item.is_pinned ? <Pin className="h-3.5 w-3.5" /> : <PinOff className="h-3.5 w-3.5" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => void deleteMemory(item.id)}
                    title="删除记忆"
                    className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--status-danger)]"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
