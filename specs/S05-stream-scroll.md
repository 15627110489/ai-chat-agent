# 切片执行单 S05：流式吸底 `wheel` 打断、推理耗时 `tabular-nums` 与助手操作条

## 1. 任务目标
对齐 `docs/design/chatgpt-tokens.md` 第 7.3–7.5 节，完善流式对话体验：
- 上滚滚轮（`wheel` `deltaY < 0`）首帧立即打断自动吸底（配合 `48px` 滚动阈值）；
- 推理折叠卡升级为 CSS Grid 平滑展开（`200ms`）、左竖线引导、实时 `Thinking... Xs` / `Thought for Xs` 等宽数字（`tabular-nums`）耗时展示；
- 流式输出末尾 `6px` 脉冲圆点光标；
- 助手消息操作条补齐一键复制与 `tabular-nums` Token/耗时统计徽标；
- 顺手修正 Light 模式下模板字符串插值 `.hljs-subst` 对比度。

## 2. 允许改动范围（切片自治区 + 核心展示组件）
- 契约：`packages/contracts/src/features/chat-stream.ts`
- 前端：`apps/web/src/features/chat-stream/**`
- 展示衔接：`apps/web/src/core/components/{ReasoningCard,MessageList,MessageBubble}.tsx`、`apps/web/src/index.css`（不动核心死锁区）

## 3. 视觉与交互验收断言
1. 保留 `data-testid="reasoning-toggle"` 并新增 `data-testid="reasoning-card"`；所有时间与 Token 统计启用 `.tabular-nums`。
2. `features/chat-stream/**` 零硬编码 `#hex`、`rgb()/hsl()` 及任意魔法像素间距，不导入任何兄弟 `features/*`。
3. 编写 Vitest 单测覆盖耗时格式化、推理标题文案、Token 统计文案及 `wheel` 上滚立即解锁阈值逻辑。
4. `pnpm harness:check -- --ui` 全绿（`Touch-Core: no`，0 Console/Page Error，双视口零横向溢出）。
