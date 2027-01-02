# 切片执行单 S02：侧边栏 ChatGPT / Codex 双模式切换与分组

## 1. 任务目标
对齐 `docs/design/chatgpt-tokens.md` 第 6 节，在侧边栏实现 `ChatGPT` 与 `Codex` 双模式切换胶囊，以及 `Pinned` / `Projects` / `Recent` 清晰分组、折叠收起与悬停操作菜单。

## 2. 允许改动范围（切片自治区）
- 契约：`packages/contracts/src/features/sidebar.ts`
- 前端：`apps/web/src/features/sidebar/**`（若需通过 `core/slots/registry.ts` 接入，不动死锁区；若确需为 `core/components/Sidebar.tsx` 增加插槽挂载点，先提最小 RFC 或用 `--allow-core` 走精审）

## 3. 视觉与交互验收断言
1. 颜色与圆角 100% 使用 `tokens.css` 变量（`--bg-sidebar`、`--bg-surface-active`、`--accent-codex`、`--radius-sm`），零硬编码 `#hex`。
2. 必须包含 `data-testid`：`sidebar-root`、`sidebar-mode-chatgpt`、`sidebar-mode-codex`、`sidebar-toggle-btn`、`new-chat-btn`。
3. 列表项统一高 `34px`，超长单行截断，悬停浮现操作按钮；切换模式与收起侧边栏时零 Console 报错、零横向溢出。
4. 编写 Vitest 单测覆盖分组排序逻辑（置顶优先 + 时间分组）与模式状态切换。
