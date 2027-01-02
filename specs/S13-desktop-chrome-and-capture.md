# S13: Electron 无边框自定义顶栏菜单、视图前进后退与一键截屏挂载

- **切片名**：`desktop-chrome-and-capture`
- **目标**：对标最新版桌面客户端录屏（00:37–00:41 与 00:47），在 Electron 桌面态（存在 `window.desktopApi` 时）提供融合式无边框顶部菜单栏（`< >` 会话视图历史导航 + `文件 / 编辑 / 视图 / 帮助` 真实功能菜单），并在输入框 `+` 菜单中打通一键屏幕截图直传附件芯片。在普通浏览器或 Playwright 纯 Web 模式下自动优雅降级，不渲染无效桌面原生项。
- **Touch-Core**：`yes (RFC-005)`（授权最小扩展 `packages/contracts/src/core/desktop.ts`、`apps/desktop/src/preload.ts` 及 `desktop.security.test.ts`）

## 验收标准

1. **Preload 白名单 IPC 扩展（`apps/desktop/` & `packages/contracts/src/core/desktop.ts`）**：
   - 新增严格类型校验的桌面宿主能力：
     - `setZoomAction(action: 'in' | 'out' | 'reset'): Promise<number>`（调用 `webContents.setZoomLevel`）
     - `toggleFullScreen(): Promise<boolean>`
     - `toggleDevTools(): Promise<void>`（仅开发环境或显式允许时生效）
     - `pickWorkspaceDirectory(): Promise<string | null>`（调用原生文件夹选择器，直接联动新建/绑定项目 `workspace_path`）
     - `captureScreenPng(): Promise<{ name: string; dataUrl: string } | null>`（利用 Electron `desktopCapturer` 抓取主屏幕高清 PNG DataURL）
   - `desktop.security.test.ts` 新增断言：确认未暴露任何任意命令执行、任意路径读写或原始 `ipcRenderer` 对象。
2. **无边框桌面顶部菜单栏（`features/desktop-chrome/`）**：
   - 仅当检测到 `window.desktopApi`（或显式桌面预览开关）时在窗口顶部渲染 `34px` 无边框标题菜单栏（空白区 `-webkit-app-region: drag`，按钮 `no-drag`，Windows 右侧预留原生窗口控制钮宽度）：
     - 左侧：侧边栏折叠钮、`‹` `›` 会话切换历史栈前进/后退按钮（基于前端真实访问过的 `sessionId` 历史栈，栈空时禁用）。
     - `文件` 菜单：`新建聊天 (Ctrl+N)`、`打开项目文件夹…`（调用 `pickWorkspaceDirectory` 直接打开创建项目弹窗并填入路径）、`设置 (Ctrl+,)`、`退出`。
     - `编辑` 菜单：`撤销`、`重做`、`剪切`、`复制`、`粘贴`、`全选`。
     - `视图` 菜单：`实际大小 (Ctrl+0)`、`放大 (Ctrl++)`、`缩小 (Ctrl+-)`、`切换侧边栏 (Ctrl+B)`、`切换右侧工作台`、`切换深浅主题`、`切换全屏 (F11)`。
     - `帮助` 菜单：`键盘快捷键速查弹窗`、`引擎连接状态`（调用已有 `/api/codex/status` 弹窗展示）。
3. **截屏直传附件流**：
   - 在桌面态点击输入框 `+` 菜单中的 `截屏` 时，调用 `window.desktopApi.captureScreenPng()`，将返回的 PNG Blob 直接通过现有 `POST /api/attachments` 上传并推入当前 Composer 待发附件芯片栏（支持缩略图预览与 `×` 移除）。
4. **测试与门禁**：
   - 单测覆盖会话访问历史栈 `back / forward` 状态机与菜单快捷键绑定。
   - `pnpm --filter @app/desktop build` 与 `pnpm harness:check -- --allow-core RFC-005 --ui` 全绿。
