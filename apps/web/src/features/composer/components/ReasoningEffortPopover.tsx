import { Check, ChevronDown } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { getTierMeta } from '../logic';
import { useComposerStore } from '../store';
import { ReasoningSlider } from './ReasoningSlider';

function formatShortModelLabel(label: string): string {
  return label.length > 18 ? `${label.slice(0, 16)}…` : label;
}

export function ReasoningEffortPopover() {
  const reasoningTier = useComposerStore((s) => s.reasoningTier);
  const selectedModel = useComposerStore((s) => s.selectedModel);
  const availableModels = useComposerStore((s) => s.availableModels);
  const setSelectedModel = useComposerStore((s) => s.setSelectedModel);
  const [open, setOpen] = useState(false);
  const ref = useRef<HTMLDivElement | null>(null);
  const meta = getTierMeta(reasoningTier);

  useEffect(() => {
    if (!open) return;
    const onPointerDown = (event: MouseEvent) => {
      if (ref.current && !ref.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  const currentOption = availableModels.find((m) => m.id === selectedModel);
  const triggerText = currentOption
    ? `${formatShortModelLabel(currentOption.label)} · ${meta.label}`
    : `思考: ${meta.label}`;

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        data-testid="reasoning-effort-trigger"
        aria-expanded={open}
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-7 items-center gap-1 rounded-[var(--radius-sm)] px-2 text-[12.5px] font-medium text-[var(--text-secondary)] transition hover:bg-[var(--bg-surface-hover)] hover:text-[var(--text-primary)]"
      >
        <span className="max-w-44 truncate">{triggerText}</span>
        <ChevronDown className="h-3.5 w-3.5 shrink-0 text-[var(--text-tertiary)]" />
      </button>

      {open ? (
        <div
          role="dialog"
          aria-label="模型与推理强度"
          className="absolute right-0 bottom-full z-[var(--z-popover)] mb-2 w-64 rounded-[var(--radius-lg)] border border-[var(--border-default)] bg-[var(--bg-elevated)] p-3 shadow-[var(--shadow-md)]"
        >
          <div className="mb-2 text-center">
            <div className="text-[13px] font-semibold text-[var(--text-primary)]">
              {meta.label}
            </div>
            <div className="text-[11.5px] text-[var(--text-tertiary)]">
              {meta.description}
            </div>
          </div>
          <div className="flex justify-center">
            <ReasoningSlider />
          </div>

          {availableModels.length > 0 ? (
            <div className="mt-3 border-t border-[var(--border-subtle)] pt-2">
              <div className="mb-1 px-1.5 text-[11px] font-medium text-[var(--text-tertiary)]">
                切换模型
              </div>
              <div className="max-h-40 space-y-0.5 overflow-y-auto">
                {availableModels.map((model) => {
                  const selected = model.id === selectedModel;
                  return (
                    <button
                      key={model.id}
                      type="button"
                      data-testid="model-option-btn"
                      onClick={() => {
                        setSelectedModel(model.id);
                        setOpen(false);
                      }}
                      className={`flex w-full items-center gap-2 rounded-[var(--radius-sm)] px-2 py-1.5 text-left text-[12.5px] hover:bg-[var(--bg-surface-hover)] ${
                        selected ? 'font-medium text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <div className="min-w-0 flex-1">
                        <div className="truncate">{model.label}</div>
                        <div className="truncate text-[10.5px] text-[var(--text-tertiary)]">
                          {model.provider_name}
                        </div>
                      </div>
                      {selected ? <Check className="h-3.5 w-3.5 shrink-0 text-[var(--accent-primary)]" /> : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}
