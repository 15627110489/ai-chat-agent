# 切片执行单 S04：`/` 斜杠工具菜单与流式吸底手动打断

## 1. 任务目标
对齐 `docs/design/chatgpt-tokens.md` 第 7.2–7.3 节，实现 `/` 斜杠工具弹出菜单（`/Search`、`/DeepResearch`、`/Image`、`/Plan`）以及消息流“距底 ≤48px 自动吸底、手动上滚立即打断并浮现回到底部圆钮”。

## 2. 允许改动范围（切片自治区）
- 契约：`packages/contracts/src/features/slash-tools.ts`
- 前端：`apps/web/src/features/slash-tools/**`

## 3. 视觉与交互验收断言
1. 输入首字符 `/` 或点击工具图标时，在输入框上方 `8px` 弹出 `280px` 宽面板（`--bg-elevated`、`--radius-lg`、`--shadow-md`）。
2. 支持 `ArrowUp` / `ArrowDown` 循环高亮、`Enter` / `Tab` 选中插入为内联胶囊标签、`Esc` 关闭。
3. 必须包含 `data-testid`：`slash-menu`、`scroll-to-bottom-btn`。
4. Vitest 单测覆盖斜杠关键字过滤、键盘索引循环以及滚动阈值（`<= 48px` vs `> 48px`）锁定/解锁状态机。
