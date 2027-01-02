import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type {
  DesktopBounds,
  DesktopCaptureSource,
  DesktopScreenshotResult,
  DesktopWindowAction,
  DesktopZoomAction,
  EmbeddedBrowserAction,
} from '@app/contracts';
import { app, desktopCapturer, dialog, globalShortcut, ipcMain, shell } from 'electron';
import { DESKTOP_IPC_CHANNELS, isAllowedExternalUrl } from '../security/policy.js';
import { EmbeddedBrowserManager } from './embeddedBrowser.js';
import { ServerManager } from './serverManager.js';
import {
  createMainWindow,
  createQuickChatWindow,
  promoteQuickChat,
  type DesktopWindows,
} from './windows.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const preloadPath = path.resolve(__dirname, '..', 'preload.js');
const rendererUrl = process.env.ELECTRON_RENDERER_URL ?? 'http://127.0.0.1:5173';
const serverEntryPath =
  process.env.SERVER_ENTRY_PATH ?? path.resolve(__dirname, '..', '..', '..', 'server', 'dist', 'index.js');

const serverManager = new ServerManager({
  host: '127.0.0.1',
  port: Number(process.env.PORT ?? '8000'),
  serverEntryPath,
});

let windows: DesktopWindows | null = null;
const embeddedBrowser = new EmbeddedBrowserManager();

function toggleQuickChatWindow(): boolean {
  if (!windows) return false;
  if (!windows.quickChat || windows.quickChat.isDestroyed()) {
    windows.quickChat = createQuickChatWindow(preloadPath, rendererUrl);
    windows.quickChat.show();
    windows.quickChat.focus();
    return true;
  }
  if (windows.quickChat.isVisible()) {
    windows.quickChat.hide();
    return false;
  }
  windows.quickChat.show();
  windows.quickChat.focus();
  return true;
}

function registerIpcHandlers(): void {
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getServerConfig, () => ({
    baseUrl: serverManager.baseUrl,
    token: serverManager.token,
  }));

  ipcMain.handle(DESKTOP_IPC_CHANNELS.openExternal, async (_event, rawUrl: unknown) => {
    if (typeof rawUrl !== 'string' || !isAllowedExternalUrl(rawUrl)) return false;
    await shell.openExternal(rawUrl);
    return true;
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.toggleQuickChat, () => toggleQuickChatWindow());

  ipcMain.handle(DESKTOP_IPC_CHANNELS.promoteQuickChat, (_event, draftText: unknown) => {
    if (windows) {
      promoteQuickChat(windows, typeof draftText === 'string' ? draftText : undefined);
    }
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.captureSources, async (): Promise<DesktopCaptureSource[]> => {
    const sources = await desktopCapturer.getSources({
      types: ['window', 'screen'],
      thumbnailSize: { width: 480, height: 300 },
    });
    return sources.map((source) => ({
      id: source.id,
      name: source.name,
      thumbnailDataUrl: source.thumbnail.toDataURL(),
    }));
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.captureScreenPng, async (): Promise<DesktopScreenshotResult | null> => {
    const sources = await desktopCapturer.getSources({
      types: ['screen'],
      thumbnailSize: { width: 1920, height: 1080 },
    });
    const primary = sources[0];
    if (!primary) return null;
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    return {
      name: `screenshot-${stamp}.png`,
      dataUrl: primary.thumbnail.toDataURL(),
    };
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.pickWorkspaceDirectory, async (): Promise<string | null> => {
    const result = windows
      ? await dialog.showOpenDialog(windows.main, { properties: ['openDirectory', 'createDirectory'] })
      : await dialog.showOpenDialog({ properties: ['openDirectory', 'createDirectory'] });
    return result.canceled ? null : (result.filePaths[0] ?? null);
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.setZoomAction, (_event, action: unknown): number => {
    if (!windows || windows.main.isDestroyed()) return 0;
    const wc = windows.main.webContents;
    const zoomAction = action as DesktopZoomAction;
    if (zoomAction === 'reset') {
      wc.setZoomLevel(0);
      return 0;
    }
    const next = Math.max(-3, Math.min(3, wc.getZoomLevel() + (zoomAction === 'in' ? 0.5 : -0.5)));
    wc.setZoomLevel(next);
    return next;
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.toggleFullScreen, (): boolean => {
    if (!windows || windows.main.isDestroyed()) return false;
    const next = !windows.main.isFullScreen();
    windows.main.setFullScreen(next);
    return next;
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.toggleDevTools, (): void => {
    if (!windows || windows.main.isDestroyed()) return;
    if (process.env.NODE_ENV !== 'production') {
      windows.main.webContents.toggleDevTools();
    }
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.windowControl, (_event, action: unknown) => {
    if (!windows || windows.main.isDestroyed()) return;
    const winAction = action as DesktopWindowAction;
    if (winAction === 'minimize') windows.main.minimize();
    if (winAction === 'maximize') {
      if (windows.main.isMaximized()) windows.main.unmaximize();
      else windows.main.maximize();
    }
    if (winAction === 'close') windows.main.close();
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.browserNavigate, (_event, url: unknown) => {
    if (!windows || typeof url !== 'string') {
      return { ok: false, url: '', error: 'Window unavailable' };
    }
    return embeddedBrowser.navigate(windows.main, url);
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.browserControl, (_event, action: unknown) => {
    embeddedBrowser.control(action as EmbeddedBrowserAction);
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.browserSetBounds, (_event, bounds: unknown) => {
    if (windows && bounds && typeof bounds === 'object') {
      embeddedBrowser.setBounds(windows.main, bounds as DesktopBounds);
    }
  });
  ipcMain.handle(DESKTOP_IPC_CHANNELS.browserHide, () => embeddedBrowser.hide());
}

async function bootstrap(): Promise<void> {
  if (process.env.SKIP_EMBEDDED_SERVER !== '1') {
    await serverManager.start();
  }
  registerIpcHandlers();
  const main = createMainWindow(preloadPath, rendererUrl);
  windows = { main, quickChat: null };
  globalShortcut.register('Alt+Space', () => toggleQuickChatWindow());
}

void app.whenReady().then(() => bootstrap());

app.on('before-quit', () => {
  embeddedBrowser.dispose();
  globalShortcut.unregisterAll();
  serverManager.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
