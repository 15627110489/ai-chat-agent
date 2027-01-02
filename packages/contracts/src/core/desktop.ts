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

export type DesktopWindowAction = 'minimize' | 'maximize' | 'close';

export interface DesktopApi {
  getServerConfig(): Promise<DesktopServerConfig>;
  openExternal(url: string): Promise<boolean>;
  toggleQuickChat(): Promise<boolean>;
  promoteQuickChatToMain(draftText?: string): Promise<void>;
  captureScreenSources(): Promise<DesktopCaptureSource[]>;
  getPlatform(): string;
  windowControl(action: DesktopWindowAction): Promise<void>;
}
