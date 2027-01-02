# 切片执行单 S03：5 档推理强度滑块、Temporary Chat 与输入法防误触

## 1. 任务目标
对齐 `docs/design/chatgpt-tokens.md` 第 7.1–7.2 节，构建桌面端 Composer 工具栏切片：5 档离散推理强度滑块（`Instant` / `Medium` / `High` / `Extra High` / `Pro`）、Temporary Chat 临时无痕开关与中文输入法 `isComposing` 防误发保护。

## 2. 允许改动范围（切片自治区）
- 契约：`packages/contracts/src/features/composer.ts`
- 前端：`apps/web/src/features/composer/**`（通过 `slotRegistry` 挂载至 `input-toolbar`）

## 3. 视觉与交互验收断言
1. 推理滑块支持鼠标点击与键盘 `ArrowLeft` / `ArrowRight` 调节，具备完整 `aria-valuetext`，映射契约允许的 `reasoning_effort`。
2. 开启 Temporary Chat 后激活 `--accent-temp-chat` 高亮，并渲染虚线提示条“临时对话不会保存历史与记忆”。
3. 必须包含 `data-testid`：`reasoning-slider`、`temp-chat-toggle`。
4. Vitest 单测覆盖 5 档档位映射、键盘步进边界及 `isComposing === true` 时按 `Enter` 不触发提交。
