import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import {
  DESKTOP_WEB_PREFERENCES,
  generateDesktopToken,
  isAllowedEmbeddedBrowserUrl,
  isAllowedExternalUrl,
  validateDesktopToken,
} from './policy.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

describe('Desktop security policy & preload audit', () => {
  it('enforces hardened Electron webPreferences', () => {
    expect(DESKTOP_WEB_PREFERENCES).toEqual({
      contextIsolation: true,
      sandbox: true,
      nodeIntegration: false,
      webSecurity: true,
      allowRunningInsecureContent: false,
    });
  });

  it('audits preload.ts for strict whitelist and zero Node primitive leaks', () => {
    const preloadPath = path.resolve(__dirname, '..', 'preload.ts');
    const source = fs.readFileSync(preloadPath, 'utf8');

    expect(source).toContain("contextBridge.exposeInMainWorld('desktopApi'");
    expect(source).toContain('desktop:capture-screen-png');
    expect(source).toContain('desktop:pick-workspace-directory');
    expect(source).toContain('desktop:set-zoom-action');
    expect(source).not.toContain('node:fs');
    expect(source).not.toContain('child_process');
    expect(source).not.toContain('exec(');
    expect(source).not.toContain('readFile');
    expect(source).not.toContain('process.env');
    expect(source).not.toContain('eval(');
    expect(source).not.toContain('new Function');
    expect(source).not.toMatch(/return\s+ipcRenderer\b/);
    expect(source).not.toMatch(/desktopApi[\s\S]*ipcRenderer\s*,/);
  });

  it('allows only https and mailto external URLs', () => {
    expect(isAllowedExternalUrl('https://openai.com/docs')).toBe(true);
    expect(isAllowedExternalUrl('mailto:team@example.com')).toBe(true);
    expect(isAllowedExternalUrl('http://insecure.example.com')).toBe(false);
    expect(isAllowedExternalUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedExternalUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedExternalUrl('data:text/html,<script>alert(1)</script>')).toBe(false);
    expect(isAllowedExternalUrl('not-a-url')).toBe(false);
  });

  it('generates and validates desktop auth tokens with timing-safe comparison', () => {
    const token = generateDesktopToken();
    expect(token.length).toBe(64);
    expect(validateDesktopToken(token, token)).toBe(true);
    expect(validateDesktopToken(token, `${token}x`)).toBe(false);
    expect(validateDesktopToken(token, '0'.repeat(64))).toBe(false);
    expect(validateDesktopToken(token, '')).toBe(false);
  });

  it('restricts embedded browser navigation to https and local dev origins', () => {
    expect(isAllowedEmbeddedBrowserUrl('https://docs.openai.com')).toBe(true);
    expect(isAllowedEmbeddedBrowserUrl('http://127.0.0.1:5173/')).toBe(true);
    expect(isAllowedEmbeddedBrowserUrl('http://localhost:3000')).toBe(true);
    expect(isAllowedEmbeddedBrowserUrl('http://example.com')).toBe(false);
    expect(isAllowedEmbeddedBrowserUrl('file:///etc/passwd')).toBe(false);
    expect(isAllowedEmbeddedBrowserUrl('javascript:alert(1)')).toBe(false);
    expect(isAllowedEmbeddedBrowserUrl('data:text/html,<h1>x</h1>')).toBe(false);
  });
});
