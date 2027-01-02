# 对标 ChatGPT 桌面端 10 切片执行队列（`009-ts-monorepo-core`）

> **执行原则**：每次只开 1 个切片分支（或独立 `git worktree`），单文件 `≤ 300` 行，必须跑通 `pnpm verify && pnpm --filter @app/web build && pnpm test:ui` 并产出《审前自检摘要卡》后方可合并。

## 切片顺序清单

| 编号 | 切片名 | 目标能力（对标 2026 年底 ChatGPT 桌面端） | 主要改动目录（自治区） | 验收要点 |
| :--- | :--- | :--- | :--- | :--- |
| **S01** | `design-tokens` | ✅ (`4e8976c`) 迁入 `docs/design/chatgpt-tokens.md` 与 `tokens.css`，打通暗/亮切换与焦点环 | `apps/web/src/core/styles/`、`docs/design/` | `pnpm test:ui` 产出 Dark/Light 双图，无硬编码色值 |
| **S02** | `sidebar-modes` | ✅ (`447eecb`) 侧边栏 `ChatGPT` / `Codex` 模式切换胶囊、`Pinned` / `Projects` / `Recent` 分组与折叠态 | `apps/web/src/features/sidebar/`、`packages/contracts/src/features/sidebar.ts` | 列表项 `34px` 单行截断、`sidebar-mode-*` 切换无报错 |
| **S03** | `composer-slider` | ✅ (`1d7d689`) 5 档离散推理强度滑块（`Instant`→`Pro`）+ Temporary Chat 虚线提示条 + 中文输入法防误触 | `apps/web/src/features/composer/` | 键盘左右键可调，`isComposing` 按 Enter 不误发 |
| **S04** | `slash-tools` | ✅ (`84d945f`) 输入 `/` 弹出工具菜单（`/Search`、`/DeepResearch`、`/Image`、`/Plan`）并插入内联标签 | `apps/web/src/features/slash-tools/` | 上下键选中、`Esc` 关闭、`slash-menu` 锚定不溢出 |
| **S05** | `stream-scroll` | ✅ (`8b9a1bd`) 流式吸底与手动上滚立即打断（阈值 `48px`）+ 圆形回到底部按钮 + 推理耗时 `tabular-nums` | `apps/web/src/features/chat-stream/` | `/mock-reasoning` 滚动不抢条，回底按钮可点击 |
| **S06** | `canvas-diff` | ✅ 右侧协作栏可拖拽分割线、Canvas 代码预览与 Codex Split Diff（红绿 Diff Token） | `apps/web/src/features/canvas/` | `/mock-canvas` 打开右栏，`960×640` 自动收起侧边栏 |
| **S07** | `projects` | ✅ Projects 项目分组、工作区绑定、防越界文件树与隔离上下文指令 | `apps/server/src/features/projects/`、`apps/web/src/features/projects/` | 跨项目上下文不串流，后端含内存 SQLite 单测 |
| **S08** | `memory` | ✅ Memory 摘要管理面板（查看/编辑/删除持久记忆 + Temporary Chat 跳过记忆） | `apps/server/src/features/memory/`、`apps/web/src/features/memory/` | 临时对话不落盘记忆，Vitest 覆盖 CRUD 与隔离 |
| **S09** | `mcp-plugins` | ✅ MCP Server 配置与状态面板、工具调用审批卡片与高危操作二次确认 | `apps/server/src/features/mcp/`、`apps/web/src/features/mcp/` | `/mock-tools` 卡片折叠/展开与审批流单测通过 |
| **S10** | `electron-desktop` | ✅ 新增 `apps/desktop`（Electron 无边框窗口、交通灯避让、`Option+Space` Quick Chat 悬浮窗与 Appshots 截窗） | `apps/desktop/`、`packages/contracts/src/core/desktop.ts`（走 RFC） | `contextBridge` 严禁暴露 Node 原语，悬浮窗可一键转主窗 |
