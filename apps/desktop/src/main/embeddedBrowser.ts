import type { DesktopBounds, EmbeddedBrowserAction } from '@app/contracts';
import { WebContentsView, type BaseWindow } from 'electron';
import { DESKTOP_WEB_PREFERENCES, isAllowedEmbeddedBrowserUrl } from '../security/policy.js';

export class EmbeddedBrowserManager {
  private view: WebContentsView | null = null;
  private host: BaseWindow | null = null;

  private ensureView(host: BaseWindow): WebContentsView {
    if (this.view && this.host === host) {
      return this.view;
    }
    this.dispose();
    const view = new WebContentsView({
      webPreferences: {
        ...DESKTOP_WEB_PREFERENCES,
        partition: 'persist:embedded-browser',
      },
    });
    view.webContents.setWindowOpenHandler(() => ({ action: 'deny' }));
    view.webContents.on('will-navigate', (event, targetUrl) => {
      if (!isAllowedEmbeddedBrowserUrl(targetUrl)) {
        event.preventDefault();
      }
    });
    host.contentView.addChildView(view);
    this.view = view;
    this.host = host;
    return view;
  }

  async navigate(host: BaseWindow, rawUrl: string): Promise<{ ok: boolean; url: string; error?: string }> {
    if (!isAllowedEmbeddedBrowserUrl(rawUrl)) {
      return {
        ok: false,
        url: rawUrl,
        error: '安全策略仅允许加载 https:// 或本地 http://127.0.0.1 / http://localhost 地址',
      };
    }
    const view = this.ensureView(host);
    await view.webContents.loadURL(rawUrl.trim());
    return { ok: true, url: rawUrl.trim() };
  }

  control(action: EmbeddedBrowserAction): void {
    if (!this.view) return;
    const nav = this.view.webContents.navigationHistory;
    if (action === 'back' && nav.canGoBack()) nav.goBack();
    if (action === 'forward' && nav.canGoForward()) nav.goForward();
    if (action === 'reload') this.view.webContents.reload();
  }

  setBounds(host: BaseWindow, bounds: DesktopBounds): void {
    const view = this.ensureView(host);
    view.setVisible(true);
    view.setBounds({
      x: Math.round(bounds.x),
      y: Math.round(bounds.y),
      width: Math.max(1, Math.round(bounds.width)),
      height: Math.max(1, Math.round(bounds.height)),
    });
  }

  hide(): void {
    if (this.view) {
      this.view.setVisible(false);
    }
  }

  dispose(): void {
    if (this.view && this.host && !this.host.isDestroyed()) {
      this.host.contentView.removeChildView(this.view);
    }
    this.view = null;
    this.host = null;
  }
}
