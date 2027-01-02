export function StatusNoticeBanner({
  message,
  onClose,
}: {
  message: string | null;
  onClose: () => void;
}) {
  if (!message) return null;
  return (
    <div className="mb-1 flex items-center justify-between rounded-[var(--radius-sm)] border border-[var(--border-default)] bg-[var(--bg-surface)] px-3 py-1.5 text-[12px] text-[var(--text-secondary)]">
      <span>{message}</span>
      <button
        type="button"
        onClick={onClose}
        className="text-[var(--text-tertiary)] hover:text-[var(--text-primary)]"
      >
        关闭
      </button>
    </div>
  );
}
