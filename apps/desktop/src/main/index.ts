import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { DesktopCaptureSource, DesktopWindowAction } from '@app/contracts';
import { app, desktopCapturer, globalShortcut, ipcMain, shell } from 'electron';
import { DESKTOP_IPC_CHANNELS, isAllowedExternalUrl } from '../security/policy.js';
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

function registerIpcHandlers(): void {
  ipcMain.handle(DESKTOP_IPC_CHANNELS.getServerConfig, () => ({
    baseUrl: serverManager.baseUrl,
    token: serverManager.token,
  }));

  ipcMain.handle(DESKTOP_IPC_CHANNELS.openExternal, async (_event, rawUrl: unknown) => {
    if (typeof rawUrl !== 'string' || !isAllowedExternalUrl(rawUrl)) {
      return false;
    }
    await shell.openExternal(rawUrl);
    return true;
  });

  ipcMain.handle(DESKTOP_IPC_CHANNELS.toggleQuickChat, () => {
    if (!windows) {
      return false;
    }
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
  });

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

  ipcMain.handle(DESKTOP_IPC_CHANNELS.windowControl, (_event, action: unknown) => {
    if (!windows || windows.main.isDestroyed()) {
      return;
    }
    const winAction = action as DesktopWindowAction;
    if (winAction === 'minimize') windows.main.minimize();
    if (winAction === 'maximize') {
      if (windows.main.isMaximized()) windows.main.unmaximize();
      else windows.main.maximize();
    }
    if (winAction === 'close') windows.main.close();
  });
}

async function bootstrap(): Promise<void> {
  if (process.env.SKIP_EMBEDDED_SERVER !== '1') {
    await serverManager.start();
  }
  registerIpcHandlers();
  const main = createMainWindow(preloadPath, rendererUrl);
  windows = { main, quickChat: null };

  globalShortcut.register('Alt+Space', () => {
    if (!windows) return;
    if (!windows.quickChat || windows.quickChat.isDestroyed()) {
      windows.quickChat = createQuickChatWindow(preloadPath, rendererUrl);
      windows.quickChat.show();
      windows.quickChat.focus();
      return;
    }
    if (windows.quickChat.isVisible()) windows.quickChat.hide();
    else {
      windows.quickChat.show();
      windows.quickChat.focus();
    }
  });
}

void app.whenReady().then(() => bootstrap());

app.on('before-quit', () => {
  globalShortcut.unregisterAll();
  serverManager.stop();
});

app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
