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
      title={temporaryChat ? '关闭临时对话' : '开启临时对话（跳过记忆）'}
      className={`flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[12px] transition ${
        temporaryChat
          ? 'bg-[var(--bg-surface-active)] font-medium text-[var(--text-primary)]'
          : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]'
      }`}
    >
      <EyeOff className="h-3.5 w-3.5" />
      <span>临时</span>
    </button>
  );
}
