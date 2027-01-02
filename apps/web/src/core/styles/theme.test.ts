import { describe, expect, it } from 'vitest';
import { resolveInitialTheme, toggleTheme } from './theme';

describe('theme helpers', () => {
  it('prefers valid stored theme over DOM attribute', () => {
    expect(resolveInitialTheme('light', 'dark')).toBe('light');
    expect(resolveInitialTheme('dark', 'light')).toBe('dark');
  });

  it('falls back to valid DOM attribute when storage is empty or invalid', () => {
    expect(resolveInitialTheme(null, 'light')).toBe('light');
    expect(resolveInitialTheme('sepia', 'light')).toBe('light');
  });

  it('defaults to dark when both sources are missing or invalid', () => {
    expect(resolveInitialTheme(null, null)).toBe('dark');
    expect(resolveInitialTheme('unknown', 'system')).toBe('dark');
  });

  it('toggles cleanly between dark and light', () => {
    expect(toggleTheme('dark')).toBe('light');
    expect(toggleTheme('light')).toBe('dark');
  });
});
