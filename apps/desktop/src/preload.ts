import type {
  DesktopApi,
  DesktopCaptureSource,
  DesktopServerConfig,
  DesktopWindowAction,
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
  getPlatform: (): string => process.platform,
  windowControl: (action: DesktopWindowAction): Promise<void> =>
    ipcRenderer.invoke('desktop:window-control', action) as Promise<void>,
};

contextBridge.exposeInMainWorld('desktopApi', desktopApi);
