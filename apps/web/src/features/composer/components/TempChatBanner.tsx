import { EyeOff } from 'lucide-react';
import { useComposerStore } from '../store';

export function TempChatBanner() {
  const temporaryChat = useComposerStore((s) => s.temporaryChat);
  if (!temporaryChat) {
    return null;
  }

  return (
    <div
      role="status"
      className="mx-auto mb-2 flex max-w-3xl items-center justify-center gap-2 rounded-[var(--radius-md)] border border-dashed border-[var(--accent-temp-chat)] bg-[var(--bg-temp-chat)] px-3 py-1.5 text-xs text-[var(--text-secondary)]"
    >
      <EyeOff className="h-3.5 w-3.5 text-[var(--accent-temp-chat)]" />
      <span>临时对话不会保存历史与记忆</span>
    </div>
  );
}
