import { EyeOff } from 'lucide-react';
import { useComposerStore } from '../store';

export function TempChatToggle() {
  const temporaryChat = useComposerStore((s) => s.temporaryChat);
  const toggleTemporaryChat = useComposerStore((s) => s.toggleTemporaryChat);

  return (
    <button
      type="button"
      data-testid="temp-chat-toggle"
      aria-pressed={temporaryChat}
      onClick={toggleTemporaryChat}
      title={temporaryChat ? '关闭临时对话' : '开启临时对话'}
      className={`flex items-center gap-1 rounded-[var(--radius-xs)] border px-2 py-1 text-xs transition ${
        temporaryChat
          ? 'border-[var(--accent-temp-chat)] bg-[var(--bg-temp-chat)] text-[var(--accent-temp-chat)]'
          : 'border-[var(--border-subtle)] bg-[var(--bg-elevated)] text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      <EyeOff className="h-3.5 w-3.5" />
      <span>临时对话</span>
    </button>
  );
}
