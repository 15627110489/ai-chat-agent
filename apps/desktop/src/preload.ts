import type {
  DesktopApi,
  DesktopCaptureSource,
  DesktopScreenshotResult,
  DesktopServerConfig,
  DesktopWindowAction,
  DesktopZoomAction,
} from '@app/contracts';
import { contextBridge, ipcRenderer } from 'electron';

const desktopApi: DesktopApi = {
  getServerConfig: (): Promise<DesktopServerConfig> =>
    ipcRenderer.invoke('desktop:get-server-config') as Promise<DesktopServerConfig>,
  openExternal: (url: string): Promise<boolean> =>
    ipcRenderer.invoke('desktop:open-external', url) as Promise<boolean>,
  toggleQuickChat: (): Promise<boolean> =>
    ipcRenderer.invoke('desktop:toggle-quick-chat') as Promise<boolean>,
  promoteQuickChatToMain: (draftText?: string): Promise<void> =>
    ipcRenderer.invoke('desktop:promote-quick-chat', draftText) as Promise<void>,
  captureScreenSources: (): Promise<DesktopCaptureSource[]> =>
    ipcRenderer.invoke('desktop:capture-sources') as Promise<DesktopCaptureSource[]>,
  captureScreenPng: (): Promise<DesktopScreenshotResult | null> =>
    ipcRenderer.invoke('desktop:capture-screen-png') as Promise<DesktopScreenshotResult | null>,
  pickWorkspaceDirectory: (): Promise<string | null> =>
    ipcRenderer.invoke('desktop:pick-workspace-directory') as Promise<string | null>,
  setZoomAction: (action: DesktopZoomAction): Promise<number> =>
    ipcRenderer.invoke('desktop:set-zoom-action', action) as Promise<number>,
  toggleFullScreen: (): Promise<boolean> =>
    ipcRenderer.invoke('desktop:toggle-fullscreen') as Promise<boolean>,
  toggleDevTools: (): Promise<void> =>
    ipcRenderer.invoke('desktop:toggle-devtools') as Promise<void>,
  getPlatform: (): string => process.platform,
  windowControl: (action: DesktopWindowAction): Promise<void> =>
    ipcRenderer.invoke('desktop:window-control', action) as Promise<void>,
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);
