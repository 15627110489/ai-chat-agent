import { beforeEach, describe, expect, it } from 'vitest';
import { SANDBOX_TIER_OPTIONS } from './components/SandboxTierMenu';
import {
  effortToDefaultTier,
  shouldSubmitOnKeyDown,
  stepReasoningTier,
  tierToReasoningEffort,
} from './logic';
import { useComposerStore } from './store';

describe('composer slider logic & store', () => {
  beforeEach(() => {
    useComposerStore.getState().reset();
  });

  it('maps all 5 reasoning tiers to contract reasoning_effort values', () => {
    expect(tierToReasoningEffort('instant')).toBe('low');
    expect(tierToReasoningEffort('medium')).toBe('medium');
    expect(tierToReasoningEffort('high')).toBe('high');
    expect(tierToReasoningEffort('extra_high')).toBe('high');
    expect(tierToReasoningEffort('pro')).toBe('high');

    expect(effortToDefaultTier('low')).toBe('instant');
    expect(effortToDefaultTier('medium')).toBe('medium');
    expect(effortToDefaultTier('high')).toBe('high');
  });

  it('steps through tiers and clamps at both boundaries', () => {
    expect(stepReasoningTier('instant', -1)).toBe('instant');
    expect(stepReasoningTier('instant', 1)).toBe('medium');
    expect(stepReasoningTier('medium', 1)).toBe('high');
    expect(stepReasoningTier('high', 1)).toBe('extra_high');
    expect(stepReasoningTier('extra_high', 1)).toBe('pro');
    expect(stepReasoningTier('pro', 1)).toBe('pro');
    expect(stepReasoningTier('pro', -1)).toBe('extra_high');
  });

  it('prevents accidental submit during Shift+Enter or IME composition', () => {
    expect(shouldSubmitOnKeyDown({ key: 'Enter', shiftKey: false, isComposing: false })).toBe(true);
    expect(shouldSubmitOnKeyDown({ key: 'Enter', shiftKey: true, isComposing: false })).toBe(false);
    expect(shouldSubmitOnKeyDown({ key: 'Enter', shiftKey: false, isComposing: true })).toBe(false);
    expect(shouldSubmitOnKeyDown({ key: 'Enter', shiftKey: false, keyCode: 229 })).toBe(false);
    expect(shouldSubmitOnKeyDown({ key: 'a', shiftKey: false, isComposing: false })).toBe(false);
  });

  it('tracks reasoning tier and temporary chat toggles in store', () => {
    useComposerStore.getState().stepTier(1);
    useComposerStore.getState().stepTier(1);
    useComposerStore.getState().toggleTemporaryChat();

    const state = useComposerStore.getState();
    expect(state.reasoningTier).toBe('high');
    expect(state.temporaryChat).toBe(true);
  });

  it('exposes all three sandbox tiers including danger_full_access', () => {
    expect(SANDBOX_TIER_OPTIONS.map((t) => t.mode)).toEqual([
      'read_only',
      'workspace_write',
      'danger_full_access',
    ]);
  });
});
