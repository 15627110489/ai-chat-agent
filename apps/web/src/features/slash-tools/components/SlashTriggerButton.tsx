import { Slash } from 'lucide-react';

interface SlashTriggerButtonProps {
  active: boolean;
  onClick: () => void;
}

export function SlashTriggerButton({ active, onClick }: SlashTriggerButtonProps) {
  return (
    <button
      type="button"
      onClick={onClick}
      title="打开工具菜单 (/)"
      aria-label="打开工具菜单"
      aria-expanded={active}
      className={`rounded-[var(--radius-xs)] border p-1.5 transition ${
        active
          ? 'border-[var(--accent-codex)] bg-[var(--accent-codex-subtle)] text-[var(--accent-codex)]'
          : 'border-[var(--border-default)] bg-[var(--bg-elevated)] text-[var(--text-primary)] hover:bg-[var(--bg-surface-hover)]'
      }`}
    >
      <Slash className="h-3.5 w-3.5" />
    </button>
  );
}
