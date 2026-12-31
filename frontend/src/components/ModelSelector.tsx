import React, { useEffect, useRef, useState } from 'react';
import { Check, ChevronDown, Plus, Settings2, Sparkles } from 'lucide-react';
import type { Provider } from '../types';

interface ModelSelectorProps {
  compact?: boolean;
  providers: Provider[];
  providerId: string | null;
  model: string | null;
  onChange: (providerId: string, model: string) => void;
  onOpenProviders: () => void;
}

function getModelBadges(model: string, supportsTools: boolean, isCodexSdk = false): string[] {
  const lower = model.toLowerCase();
  const badges: string[] = [];
  if (isCodexSdk) badges.push('SDK');
  if (/(reasoner|r1|o1|o3|o4|thinking|qwq)/.test(lower)) badges.push('推理');
  if (/(4o|vision|claude-3|claude-4|gemini|vl|gpt-5|gpt-6)/.test(lower)) badges.push('视觉');
  if (supportsTools) badges.push('工具');
  return badges;
}

export const ModelSelector: React.FC<ModelSelectorProps> = ({
  compact = false,
  providers,
  providerId,
  model,
  onChange,
  onOpenProviders,
}) => {
  const [open, setOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const handleClickOutside = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    const close = (e: KeyboardEvent) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', close);
    };
  }, [open]);

  const enabledProviders = providers.filter((p) => p.is_enabled && p.models.length > 0);
  const currentProvider = providers.find((p) => p.id === providerId);

  return (
    <div className="relative" ref={menuRef}>
      <button
        type="button"
        aria-expanded={open}
        title="选择模型"
        onClick={() => enabledProviders.length ? setOpen(v => !v) : onOpenProviders()}
        className="group inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl hover:bg-[var(--bg-surface)] transition text-[15px] font-semibold"
      >
        {compact ? <span className="truncate">{model || (enabledProviders.length ? '选择模型' : '配置模型')}</span> : model ? (
          <>
            <span className="max-w-[240px] truncate">{model}</span>
            {currentProvider && (
              <span className="text-xs font-normal text-[var(--text-muted)] hidden sm:inline">
                {currentProvider.name}
              </span>
            )}
          </>
        ) : (
          <span className="inline-flex items-center gap-1.5">
            <span>ChatGPT</span>
            <span className="text-xs font-normal px-1.5 py-0.5 rounded-md bg-[var(--bg-surface)] text-[var(--text-secondary)]">
              选择模型
            </span>
          </span>
        )}
        <ChevronDown
          className={`w-4 h-4 text-[var(--text-muted)] transition-transform ${
            open ? 'rotate-180' : ''
          }`}
        />
      </button>

      {open && (
        <div className={`absolute ${compact ? "model-options bottom-full right-0 mb-2" : "left-0 top-full mt-2"} w-80 rounded-2xl bg-[var(--bg-main)] border border-[var(--border-strong)] shadow-2xl py-2 z-40 overflow-y-auto`}>
          {enabledProviders.length === 0 ? (
            <div className="px-4 py-5 text-center space-y-3">
              <div className="w-9 h-9 mx-auto rounded-full bg-[var(--bg-surface)] flex items-center justify-center">
                <Sparkles className="w-4 h-4" />
              </div>
              <div className="space-y-1">
                <p className="text-sm font-medium">尚未配置可用模型</p>
                <p className="text-xs text-[var(--text-muted)]">
                  支持 OpenAI、Claude、Gemini、DeepSeek、Ollama 及任意兼容接口
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onOpenProviders();
                }}
                className="inline-flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-xl bg-[var(--accent-bg)] text-[var(--accent-fg)] text-xs font-semibold transition"
              >
                <Plus className="w-3.5 h-3.5" />
                立即配置模型提供商
              </button>
            </div>
          ) : (
            <>
              <div className="max-h-80 overflow-y-auto px-1.5 space-y-2">
                {enabledProviders.map((p) => (
                  <div key={p.id}>
                    <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-medium text-[var(--text-muted)] uppercase tracking-wide">
                      <span className="truncate">{p.name}</span>
                      <span className="text-[10px] opacity-75">{p.provider_type}</span>
                    </div>
                    <div className="space-y-0.5">
                      {p.models.map((m) => {
                        const isSelected = p.id === providerId && m === model;
                        const badges = getModelBadges(
                          m,
                          p.supports_tools,
                          p.provider_type === 'codex_sdk'
                        );
                        return (
                          <button
                            key={`${p.id}::${m}`}
                            type="button"
                            onClick={() => {
                              onChange(p.id, m);
                              setOpen(false);
                            }}
                            className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-xl text-left text-sm transition ${
                              isSelected
                                ? 'bg-[var(--bg-surface)] font-medium'
                                : 'text-[var(--text-secondary)] hover:bg-[var(--bg-surface)]/60 hover:text-[var(--text-primary)]'
                            }`}
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate">{m}</div>
                              {badges.length > 0 && (
                                <div className="flex gap-1 mt-0.5">
                                  {badges.map((b) => (
                                    <span
                                      key={b}
                                      className="text-[9px] px-1.5 py-0.2 rounded bg-[var(--bg-sidebar)] text-[var(--text-muted)] border border-[var(--border-subtle)]"
                                    >
                                      {b}
                                    </span>
                                  ))}
                                </div>
                              )}
                            </div>
                            {isSelected && <Check className="w-4 h-4 shrink-0" />}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))}
              </div>

              <div className="mt-2 pt-2 border-t border-[var(--border-subtle)] px-1.5">
                <button
                  type="button"
                  onClick={() => {
                    setOpen(false);
                    onOpenProviders();
                  }}
                  className="w-full flex items-center gap-2 px-2.5 py-2 rounded-xl text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-surface)] transition"
                >
                  <Settings2 className="w-3.5 h-3.5" />
                  管理模型提供商与密钥...
                </button>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
};
