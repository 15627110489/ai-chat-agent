import crypto from 'node:crypto';

export const DESKTOP_WEB_PREFERENCES = {
  contextIsolation: true,
  sandbox: true,
  nodeIntegration: false,
  webSecurity: true,
  allowRunningInsecureContent: false,
} as const;

export const DESKTOP_IPC_CHANNELS = {
  getServerConfig: 'desktop:get-server-config',
  openExternal: 'desktop:open-external',
  toggleQuickChat: 'desktop:toggle-quick-chat',
  promoteQuickChat: 'desktop:promote-quick-chat',
  captureSources: 'desktop:capture-sources',
  captureScreenPng: 'desktop:capture-screen-png',
  pickWorkspaceDirectory: 'desktop:pick-workspace-directory',
  setZoomAction: 'desktop:set-zoom-action',
  toggleFullScreen: 'desktop:toggle-fullscreen',
  toggleDevTools: 'desktop:toggle-devtools',
  browserNavigate: 'desktop:embedded-browser-navigate',
  browserControl: 'desktop:embedded-browser-control',
  browserSetBounds: 'desktop:embedded-browser-bounds',
  browserHide: 'desktop:embedded-browser-hide',
  windowControl: 'desktop:window-control',
} as const;

export function generateDesktopToken(): string {
  return crypto.randomBytes(32).toString('hex');
}

export function validateDesktopToken(expected: string, actual: string): boolean {
  if (!expected || !actual) {
    return false;
  }
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(actual, 'utf8');
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

export function isAllowedExternalUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    return parsed.protocol === 'https:' || parsed.protocol === 'mailto:';
  } catch {
    return false;
  }
}

export function isAllowedEmbeddedBrowserUrl(rawUrl: string): boolean {
  try {
    const parsed = new URL(rawUrl.trim());
    if (parsed.protocol === 'https:') {
      return true;
    }
    if (
      parsed.protocol === 'http:' &&
      (parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost')
    ) {
      return true;
    }
    return false;
  } catch {
    return false;
  }
}
