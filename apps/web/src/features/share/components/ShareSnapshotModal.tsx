import type { Message } from '@app/contracts';
import { Check, Copy, Download, Link2, X } from 'lucide-react';
import { useState } from 'react';
import { createShareSnapshot, extractSharePreview, type ShareSnapshotResponse } from '../api';

interface ShareSnapshotModalProps {
  open: boolean;
  sessionId: string | null;
  title: string;
  messages: Message[];
  onClose: () => void;
}

export function ShareSnapshotModal({
  open,
  sessionId,
  title,
  messages,
  onClose,
}: ShareSnapshotModalProps) {
  const [snapshot, setSnapshot] = useState<ShareSnapshotResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open || !sessionId) return null;

  const preview = extractSharePreview(messages);

  const handleCreate = async () => {
    setLoading(true);
    setError(null);
    try {
      const created = await createShareSnapshot(sessionId);
      setSnapshot(created);
      const absUrl = `${window.location.origin}${created.url}`;
      void navigator.clipboard?.writeText(absUrl);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch (err) {
      setError(err instanceof Error ? err.message : '生成快照失败');
    } finally {
      setLoading(false);
    }
  };

  const handleDownload = () => {
    if (!snapshot) return;
    const blob = new Blob([snapshot.html], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `${title.replace(/[\\/:*?"<>|]/g, '_') || 'chat-snapshot'}.html`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div
      data-testid="share-snapshot-modal"
      className="fixed inset-0 z-[var(--z-modal)] flex items-center justify-center bg-[var(--bg-overlay)] p-4"
    >
      <div className="w-full max-w-lg rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-5 shadow-[var(--shadow-lg)]">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="truncate text-[15px] font-semibold text-[var(--text-primary)]">
            分享“{title}”
          </h2>
          <button
            type="button"
            onClick={() => {
              setSnapshot(null);
              setError(null);
              onClose();
            }}
            className="rounded-[var(--radius-xs)] p-1 text-[var(--text-tertiary)] hover:bg-[var(--bg-surface-hover)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mb-4 space-y-3 rounded-[var(--radius-md)] border border-[var(--border-subtle)] bg-[var(--bg-surface)] p-4">
          {preview.firstUserText ? (
            <div className="flex justify-end">
              <div className="max-w-[78%] rounded-[var(--radius-xl)] bg-[var(--bg-user-bubble)] px-3.5 py-2 text-[13px] text-[var(--text-primary)]">
                {preview.firstUserText}
              </div>
            </div>
          ) : null}
          {preview.firstAssistantText ? (
            <div className="text-[13px] leading-relaxed text-[var(--text-secondary)]">
              {preview.firstAssistantText}
            </div>
          ) : null}
          <div className="text-[11px] text-[var(--text-tertiary)]">
            仅导出当前激活分支的只读内容，不包含任何 API Key 或系统敏感配置。
          </div>
        </div>

        {error ? (
          <div className="mb-3 rounded-[var(--radius-sm)] border border-[var(--status-danger)] bg-[var(--diff-del-bg)] px-3 py-2 text-[12px] text-[var(--diff-del-text)]">
            {error}
          </div>
        ) : null}

        {snapshot ? (
          <div className="mb-3 flex items-center gap-2 rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3 py-2 text-[12px]">
            <Link2 className="h-3.5 w-3.5 shrink-0 text-[var(--accent-codex)]" />
            <span className="min-w-0 flex-1 truncate font-mono text-[var(--text-secondary)]">
              {snapshot.url}
            </span>
            <button
              type="button"
              onClick={() => {
                void navigator.clipboard?.writeText(`${window.location.origin}${snapshot.url}`);
                setCopied(true);
                setTimeout(() => setCopied(false), 1500);
              }}
              className="inline-flex items-center gap-1 rounded-[var(--radius-xs)] px-2 py-0.5 text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              {copied ? <Check className="h-3 w-3 text-[var(--status-success)]" /> : <Copy className="h-3 w-3" />}
              <span>{copied ? '已复制' : '复制'}</span>
            </button>
          </div>
        ) : null}

        <div className="flex items-center justify-end gap-2">
          {snapshot ? (
            <button
              type="button"
              onClick={handleDownload}
              className="inline-flex items-center gap-1.5 rounded-[var(--radius-pill)] border border-[var(--border-default)] bg-[var(--bg-canvas)] px-3.5 py-1.5 text-[12.5px] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]"
            >
              <Download className="h-3.5 w-3.5" />
              <span>下载 HTML</span>
            </button>
          ) : null}
          <button
            type="button"
            disabled={loading}
            onClick={() => void handleCreate()}
            className="rounded-[var(--radius-pill)] bg-[var(--text-primary)] px-4 py-1.5 text-[12.5px] font-medium text-[var(--bg-canvas)] hover:opacity-90 disabled:opacity-40"
          >
            {loading ? '生成中…' : snapshot ? '重新生成快照' : '创建快照链接'}
          </button>
        </div>
      </div>
    </div>
  );
}
