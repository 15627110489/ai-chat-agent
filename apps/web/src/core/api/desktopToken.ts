import type { DesktopApi } from '@app/contracts';

declare global {
  interface Window {
    desktopApi?: DesktopApi;
  }
}

let cachedToken: string | null = null;

export async function getDesktopAuthHeaders(): Promise<Record<string, string>> {
  if (typeof window === 'undefined' || !window.desktopApi) {
    return {};
  }
  if (!cachedToken) {
    const config = await window.desktopApi.getServerConfig();
    cachedToken = config.token;
  }
  return cachedToken ? { 'X-Desktop-Token': cachedToken } : {};
}
