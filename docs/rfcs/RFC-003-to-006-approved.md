# 核心死锁区变更授权汇总（`RFC-003` 至 `RFC-006`）

> 本文件为 `S11–S16` 切片涉及核心死锁区最小契约与 Token 升级的正式预批方案。执行对应切片时，在 `pnpm harness:check -- --allow-core RFC-00X --ui` 与 Git Commit Trailer `Touch-Core: yes (RFC-00X)` 中引用对应编号即可。

## RFC-003（对应 `S11`）：升级 `tokens.css` 与 `chatgpt-tokens.md` 至 V2.0 Light-First 色板

- **变更死锁文件**：
  - `docs/design/chatgpt-tokens.md`
  - `apps/web/src/core/styles/tokens.css`
- **原因**：原 V1 Token 以 2025 网页版深炭灰为默认色板，与最新版统一 Codex/ChatGPT 桌面端（纯白 `#FFFFFF` 画布、`#EAF2FF` 冰蓝用户气泡、`#1D63ED` 皇家蓝发送圆钮、`#DC4C3E` 沙盒警示橙红）不符。
- **兼容性保证**：100% 保留原有 CSS 变量名及 `--bg-main`/`--text-muted`/`--accent-bg`/`--accent-fg` 兼容别名，仅将 `:root` 默认映射切换为 `light` 并新增 `--bg-code-inline`、`--accent-sandbox-write`、`--accent-sandbox-subtle`、`--shadow-composer`。

## RFC-004（对应 `S12`）：单轮模型选择与消息级实际模型记录

- **变更死锁文件**：
  - `packages/contracts/src/core/chat.ts`
  - `packages/contracts/src/core/message.ts`
  - `apps/server/src/core/db/schema.ts`
  - `apps/server/src/core/engine/types.ts`
- **最小契约变更**：
  1. `ChatStreamRequestSchema` 新增可选字段 `model: z.string().min(1).max(120).optional()`。
  2. `MessageNodeSchema` 与 SQLite `messages` 表新增可空列 `modelId: text('model_id')`（对旧库执行幂等 `ALTER TABLE messages ADD COLUMN model_id TEXT` 迁移，不破坏历史数据）。
  3. `EngineTurnInput` 透传可选 `model`，使前端仅在相邻两条助手消息真实 `modelId` 发生变化时渲染 `模型已从 A 更改为 B` 分割线。

## RFC-005（对应 `S13` 与 `S15`）：桌面菜单/截屏 IPC 契约与三档沙盒枚举

- **变更死锁文件**：
  - `packages/contracts/src/core/desktop.ts`
  - `packages/contracts/src/core/chat.ts`
  - `apps/desktop/src/preload.ts`
  - `apps/desktop/src/security/desktop.security.test.ts`
- **最小契约与安全边界**：
  1. `desktop.ts` 与 `preload.ts` 仅新增固定参数白名单 IPC 方法：`setZoomAction('in' | 'out' | 'reset')`、`toggleFullScreen()`、`toggleDevTools()`、`pickWorkspaceDirectory()`（由主进程 `dialog.showOpenDialog` 返回用户显式选中的目录路径，渲染层无任意路径枚举权）、`capturePrimaryScreenPng()`（返回受限 DataURL 供前端上传附件）。严禁暴露 `ipcRenderer` 或 `fs`。
  2. `chat.ts` 中 `SandboxModeSchema` 扩展为 `z.enum(['read_only', 'workspace_write', 'danger_full_access'])`，在 `codexEngine.ts` 内一一映射至 Codex SDK 的 `'read-only' | 'workspace-write' | 'danger-full-access'`。

## RFC-006（对应 `S16`）：受控内嵌浏览器视图（`WebContentsView`）IPC 契约

- **变更死锁文件**：
  - `packages/contracts/src/core/desktop.ts`
  - `apps/desktop/src/preload.ts`
  - `apps/desktop/src/security/desktop.security.test.ts`
- **最小契约与安全边界**：
  1. 主进程通过受控 `WebContentsView` 承载右侧分屏浏览器面板，强制启用 `contextIsolation: true, sandbox: true, nodeIntegration: false`，且与主界面使用独立 `persist:embedded-browser` session partition 隔离 Cookie/Storage。
  2. URL 协议白名单仅放行 `https:` 与本地开发调试地址 `http://127.0.0.1` / `http://localhost`；严禁加载 `file:`、`javascript:`、`data:` 导航，并在 `desktop.security.test.ts` 中补充协议拦截单测。
