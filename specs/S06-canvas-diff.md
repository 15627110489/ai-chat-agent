# 切片执行单 S06：右侧可拖拽协作栏、Canvas 编辑预览与 Codex Split Diff

## 1. 任务目标
对齐 `docs/design/chatgpt-tokens.md` 第 5.2 节与第 2 节 Diff Token，升级右侧协作栏：
- 支持左边缘 `6px` 热区拖拽调宽与键盘 `ArrowLeft`/`ArrowRight` 步进（最小 `360px`，窄窗自适应上限）；
- 支持 `preview`（只读预览）、`edit`（可编辑草稿）、`diff`（Codex Split Diff 红绿对比）三态切换；
- Split Diff 使用 `--diff-add-bg`/`--diff-add-text`、`--diff-del-bg`/`--diff-del-text` 与 `tabular-nums` 行号/增删计数。

## 2. 允许改动范围（切片自治区）
- 契约：`packages/contracts/src/features/canvas.ts`
- 前端：`apps/web/src/features/canvas/**`、`apps/web/src/App.tsx`（替换旧空壳 `WorkbenchShell` 挂载）
- 路线图：`docs/roadmap/slices.md`

## 3. 视觉与交互验收断言
1. 必须包含 `data-testid="right-rail"` 与 `data-testid="workbench-tab"`；颜色 100% 使用 `tokens.css` 变量，零硬编码 `#hex`。
2. `960×640` 视口下打开右栏时自动收起侧边栏，零横向溢出、零 Console/Page Error。
3. 编写 Vitest 单测覆盖 `clampRailWidth`、`computeSplitDiff`、`summarizeDiff` 与 `useCanvasStore` 基线更新逻辑。
4. `pnpm harness:check -- --ui` 全绿（`Touch-Core: no`）。
