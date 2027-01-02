# S10: Electron 桌面宿主、Quick Chat 与 X-Desktop-Token 安全底座

- **切片名**：`electron-desktop`
- **目标**：构建 `apps/desktop` Electron 桌面宿主（无边框主窗 `1280×820` / 最小 `960×640`、交通灯/标题栏避让、`Option+Space`/`Alt+Space` Quick Chat 悬浮窗与一键转主窗、Appshots 截窗能力）、`packages/contracts/src/core/desktop.ts` 桌面契约、服务端 `X-Desktop-Token` 鉴权（`MOCK_ENGINE=1` 自动关闭）以及严格受限的 `preload.ts` 白名单桥接。
- **Touch-Core**：`yes (RFC-002)`（已授权变更死锁区：`packages/contracts/src/core/desktop.ts`、`packages/contracts/src/core/errors.ts`、`packages/contracts/src/core/index.ts`、`apps/desktop/src/preload.ts`、`apps/desktop/src/security/**`）

## 验收标准

1. **契约**：`packages/contracts/src/core/desktop.ts` 导出 `DesktopServerConfigSchema`、`DesktopBoundsSchema`、`DesktopCaptureSourceSchema`、`DesktopApi`；`errors.ts` 新增 `ErrorCode.UNAUTHORIZED = 'ERR_CORE_UNAUTHORIZED'`。
2. **服务端安全**：
   - `buildServer` 支持 `desktopAuthToken?: string`；非 `mock` 模式且设置 Token 时，对除 `GET /api/health` 和 `OPTIONS` 预检外的所有 `/api/*` 请求使用 `crypto.timingSafeEqual` 校验 `X-Desktop-Token`，失败返回 `401` + `ERR_CORE_UNAUTHORIZED`。
   - `apps/server/src/core/http/desktopAuth.security.test.ts` 覆盖放行/拒绝/Mock 旁路。
3. **前端透传**：`apps/web/src/core/api/desktopToken.ts` 在 `window.desktopApi` 存在时自动注入 `X-Desktop-Token`，浏览器与 Playwright `MOCK_ENGINE=1` 零侵入。
4. **桌面安全**：
   - `DESKTOP_WEB_PREFERENCES` 强制 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`、`webSecurity: true`、`allowRunningInsecureContent: false`。
   - `preload.ts` 仅通过显式 IPC 通道白名单暴露 `window.desktopApi`，严禁暴露 `fs`/`child_process`/`process.env`/原始 `ipcRenderer`。
   - `isAllowedExternalUrl` 仅允许 `https:` 与 `mailto:`。
   - `apps/desktop/src/security/desktop.security.test.ts` 覆盖全部安全红线与静态审计。
5. **验证**：
   - `pnpm --filter @app/desktop build` 通过。
   - `pnpm harness:check -- --allow-core RFC-002 --ui` 全绿。
