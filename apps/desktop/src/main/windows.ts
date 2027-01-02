import path from 'node:path';
import { BrowserWindow, shell } from 'electron';
import { DESKTOP_WEB_PREFERENCES, isAllowedExternalUrl } from '../security/policy.js';

export interface DesktopWindows {
  main: BrowserWindow;
  quickChat: BrowserWindow | null;
}

function attachExternalLinkGuard(win: BrowserWindow): void {
  win.webContents.setWindowOpenHandler(({ url }) => {
    if (isAllowedExternalUrl(url)) {
      void shell.openExternal(url);
    }
    return { action: 'deny' };
  });
}

export function createMainWindow(preloadPath: string, startUrl: string): BrowserWindow {
  const isMac = process.platform === 'darwin';
  const win = new BrowserWindow({
    width: 1280,
    height: 820,
    minWidth: 960,
    minHeight: 640,
    show: false,
    titleBarStyle: isMac ? 'hiddenInset' : 'hidden',
    titleBarOverlay: isMac
      ? undefined
      : {
          color: '#171717',
          symbolColor: '#ececec',
          height: 36,
        },
    trafficLightPosition: isMac ? { x: 14, y: 14 } : undefined,
    webPreferences: {
      ...DESKTOP_WEB_PREFERENCES,
      preload: path.resolve(preloadPath),
    },
  });

  attachExternalLinkGuard(win);
  win.once('ready-to-show', () => win.show());
  void win.loadURL(startUrl);
  return win;
}

export function createQuickChatWindow(preloadPath: string, startUrl: string): BrowserWindow {
  const win = new BrowserWindow({
    width: 640,
    height: 440,
    minWidth: 480,
    minHeight: 280,
    frame: false,
    alwaysOnTop: true,
    show: false,
    resizable: true,
    webPreferences: {
      ...DESKTOP_WEB_PREFERENCES,
      preload: path.resolve(preloadPath),
    },
  });

  attachExternalLinkGuard(win);
  const url = new URL(startUrl);
  url.searchParams.set('quickChat', '1');
  void win.loadURL(url.toString());
  return win;
}

export function promoteQuickChat(windows: DesktopWindows, draftText?: string): void {
  if (windows.quickChat && !windows.quickChat.isDestroyed()) {
    windows.quickChat.hide();
  }
  if (!windows.main.isDestroyed()) {
    if (windows.main.isMinimized()) {
      windows.main.restore();
    }
    windows.main.show();
    windows.main.focus();
    if (draftText && draftText.trim()) {
      windows.main.webContents.send('desktop:promoted-draft', draftText.trim());
    }
  }
}
