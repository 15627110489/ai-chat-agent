export type ThemeMode = 'dark' | 'light';

export const THEME_STORAGE_KEY = 'ai-chat-agent:theme';

function isThemeMode(value: string | null): value is ThemeMode {
  return value === 'dark' || value === 'light';
}

export function resolveInitialTheme(stored: string | null, domAttr: string | null): ThemeMode {
  if (isThemeMode(stored)) {
    return stored;
  }
  if (isThemeMode(domAttr)) {
    return domAttr;
  }
  return 'light';
}

export function getInitialTheme(): ThemeMode {
  if (typeof window === 'undefined' || typeof document === 'undefined') {
    return 'light';
  }
  let stored: string | null = null;
  try {
    stored = window.localStorage.getItem(THEME_STORAGE_KEY);
  } catch {
    stored = null;
  }
  const domAttr = document.documentElement.getAttribute('data-theme');
  return resolveInitialTheme(stored, domAttr);
}

export function applyTheme(theme: ThemeMode): void {
  if (typeof document !== 'undefined') {
    document.documentElement.setAttribute('data-theme', theme);
  }
  if (typeof window !== 'undefined') {
    try {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore storage quota or private-mode restrictions.
    }
  }
}

export function toggleTheme(current: ThemeMode): ThemeMode {
  return current === 'dark' ? 'light' : 'dark';
}
