import { z } from 'zod';

export const DesktopServerConfigSchema = z.object({
  baseUrl: z.string().url(),
  token: z.string().min(1),
});
export type DesktopServerConfig = z.infer<typeof DesktopServerConfigSchema>;

export const DesktopBoundsSchema = z.object({
  x: z.number().int(),
  y: z.number().int(),
  width: z.number().int().positive(),
  height: z.number().int().positive(),
});
export type DesktopBounds = z.infer<typeof DesktopBoundsSchema>;

export const DesktopCaptureSourceSchema = z.object({
  id: z.string().min(1),
  name: z.string(),
  thumbnailDataUrl: z.string(),
});
export type DesktopCaptureSource = z.infer<typeof DesktopCaptureSourceSchema>;

export const DesktopScreenshotResultSchema = z.object({
  name: z.string().min(1),
  dataUrl: z.string().startsWith('data:image/png;base64,'),
});
export type DesktopScreenshotResult = z.infer<typeof DesktopScreenshotResultSchema>;

export type DesktopWindowAction = 'minimize' | 'maximize' | 'close';
export type DesktopZoomAction = 'in' | 'out' | 'reset';
export type EmbeddedBrowserAction = 'back' | 'forward' | 'reload';

export interface DesktopApi {
  getServerConfig(): Promise<DesktopServerConfig>;
  openExternal(url: string): Promise<boolean>;
  toggleQuickChat(): Promise<boolean>;
  promoteQuickChatToMain(draftText?: string): Promise<void>;
  captureScreenSources(): Promise<DesktopCaptureSource[]>;
  captureScreenPng(): Promise<DesktopScreenshotResult | null>;
  pickWorkspaceDirectory(): Promise<string | null>;
  setZoomAction(action: DesktopZoomAction): Promise<number>;
  toggleFullScreen(): Promise<boolean>;
  toggleDevTools(): Promise<void>;
  embeddedBrowserNavigate(url: string): Promise<{ ok: boolean; url: string; error?: string }>;
  embeddedBrowserControl(action: EmbeddedBrowserAction): Promise<void>;
  embeddedBrowserSetBounds(bounds: DesktopBounds): Promise<void>;
  embeddedBrowserHide(): Promise<void>;
  getPlatform(): string;
  windowControl(action: DesktopWindowAction): Promise<void>;
}
