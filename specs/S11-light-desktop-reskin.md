# S11: 最新版客户端 Light-First 纯前端视觉换肤（零假控件基线）

- **切片名**：`light-desktop-reskin`
- **目标**：在不改动任何后端路由、不新增未开发假按钮的前提下，将 `apps/web` 现有 `S01–S10` 全部已实现功能 1:1 换肤为最新版 Codex + ChatGPT 桌面端浅色默认视觉（参看 `docs/architecture/03-product-ui-design.md` 与 `docs/design/ui-reference-prototype.html`）。
- **Touch-Core**：`yes (RFC-003)`（仅允许更新 `docs/design/chatgpt-tokens.md` 与 `apps/web/src/core/styles/tokens.css`）

## 严禁事项（Zero Fake Controls 红线）

1. **严禁渲染未开发控件**：顶栏不得塞入假 `文件/编辑/视图/帮助` 菜单或假 `分享` 按钮；侧边栏不得塞入假 `定时任务`、`更多 ▸`、`Chandler` 或写死的个人邮箱头像；消息底部不得塞入假点赞/点踩或假朗读按钮；输入框不得塞入假麦克风、假 `Tab` 续写提示、假第 3 档 `完全访问` 或假模型切换标签。
2. **严禁硬编码颜色**：`apps/web/src/features/**` 内所有颜色一律通过 `var(--*)` 引用 `tokens.css`。
3. **严控文件行数**：每个修改或拆分后的 `.ts` / `.tsx` 有效代码行 `≤ 300` 行。

## 改造清单与验收标准

1. **Light-First 主题底座（`tokens.css` & `theme.ts`）**：
   - 将 `docs/design/tokens.v2.ready.css` 应用至 `apps/web/src/core/styles/tokens.css`，同步更新 `docs/design/chatgpt-tokens.md`。
   - `apps/web/index.html` 根节点默认设为 `<html lang="zh-CN" data-theme="light">`。
   - `apps/web/src/core/styles/theme.ts` 中 `resolveInitialTheme` 与 `getInitialTheme` 无缓存时的默认返回值由 `'dark'` 改为 `'light'`，并同步更新 `apps/web/src/core/styles/theme.test.ts` 的默认主题断言。
2. **左侧双模式侧栏与文件夹无竖线缩进树（`features/sidebar/`）**：
   - `SidebarModeSwitcher.tsx`：改为侧栏顶部左侧无框粗体下拉按钮 `Codex ⌄` / `ChatGPT ⌄`（保留 `data-testid="sidebar-mode-codex"` 与 `data-testid="sidebar-mode-chatgpt"`），右侧并列搜索按钮与收起侧栏按钮（`data-testid="sidebar-toggle-btn"`）。
   - `DesktopSidebar.tsx`：顶部放置无外框 `新聊天` 行（`data-testid="new-chat-btn"`）；在 `Codex` 模式下展示 `置顶`、`项目`、`最近`；切换至 `ChatGPT` 模式时隐藏 `项目` 文件夹树（仅展示 `置顶` 与按时间分组的 `聊天记录`）。
   - `SidebarProjectsSection.tsx` & `SidebarSessionRow.tsx`：项目父行使用 `📁` 线性文件夹图标 + 项目名 + 悬停 `+` 新建项目对话；项目下属会话采用 `padding-left: 24px` 纯左缩进（无竖向引导线），激活行背景 `var(--bg-surface-active)`、圆角 `8px`，超长标题采用右侧 CSS `mask-image` 渐变遮罩；单个项目会话超过 5 条时支持 `展开显示 / 收起` 折叠。
   - 底部栏保持真实可用的 `设置` 入口与明暗主题切换图标按钮。
3. **纯白顶栏与消息流排版（`AppHeader.tsx`、`MessageBubble.tsx`、`ReasoningCard.tsx`、`MessagePartView.tsx`）**：
   - `AppHeader.tsx`：去除厚重灰底，融入 `--bg-canvas`；左侧显示当前会话标题，右侧仅保留真实 `TempChatToggle`（`data-testid="temp-chat-toggle"`）与右侧工作台开关按钮。
   - `MessageBubble.tsx`（用户消息）：右对齐 `max-width: 72%`，底色 `var(--bg-user-bubble)`（Light `#EAF2FF`），圆角 `18px`；文本内容高度超过 `120px`（或超过 4 行）时默认折叠，底部叠加同色渐变遮罩与 `显示更多 ∨` / `收起 ∧` 按钮；悬停显示真实 `编辑重发` 操作。
   - `ReasoningCard.tsx` & `features/chat-stream/logic.ts`：去除灰色卡片边框与底色，渲染为单行无框浅灰折叠按钮（进行中 `思考中... 2.4s ›`，完成后 `用时 3.2秒 ›` / `用时 1分 05秒 ›`，保留 `data-testid="reasoning-card"` 与 `.tabular-nums`），展开态仅保留左侧 `2px solid var(--border-strong)` 竖线与推理文本；同步更新 `features/chat-stream/chat-stream.test.ts` 的格式化单测（注意保留服务端 Mock 引擎正文里的 `思考完成` 字样以兼容 `e2e/ui-verify.spec.ts`）。
   - `MessagePartView.tsx` / `index.css`：Markdown 表格去除全部外边框、竖向列线与灰底表头，仅保留 `1px solid var(--border-subtle)` 横向底线与加粗表头；行内代码采用 `--bg-code-inline` + `1px solid var(--border-default)` 胶囊。
   - 助手消息底部仅渲染真实 `Copy`、`Regenerate` 与 `< 1 / 2 >` `branch-switcher`。
4. **纯白悬浮输入框与 5 节点蓝色滑块上弹浮层（`ChatComposer.tsx` & `features/composer/`）**：
   - 彻底移除横跨主舞台的输入框顶部分割线；新会话无消息时，将引导标题 `有什么可以帮你的？` 与输入框整体垂直居中。
   - 输入框外层卡片采用 `--bg-elevated`、`1px solid var(--border-default)`、`border-radius: var(--radius-composer)`（`22px`）与 `var(--shadow-composer)`。
   - 底部左区仅放置：真实 `+` 附件上传按钮、`/` 触发按钮、`Codex` 模式下的两档沙盒按钮（`read_only` 浅灰 `只读` vs `workspace_write` 点亮 `var(--accent-sandbox-write)` `#DC4C3E` 橙红盾牌 `工作区可写`）。
   - 底部右区：将原常驻平铺的 `ReasoningSlider` 收纳进 `思考: <档位> ⌄` 触发按钮（`data-testid="reasoning-effort-trigger"`），点击在正上方弹出圆角白卡浮层，内含当前档位说明与 5 节点皇家蓝离散滑块（保留 `data-testid="reasoning-slider"` 与左右方向键步进）；最右侧为 `32px × 32px` `var(--accent-primary)`（`#1D63ED`）皇家蓝圆形发送/停止按钮（保留 `data-testid="composer-send-btn"` / `composer-stop-btn`）。
5. **自动化验证**：
   - `pnpm harness:check -- --allow-core RFC-003 --ui` 一次全绿通过，检查 `.artifacts/ui-check/` 下 `light` 与 `dark` 四张截图无溢出、对比度清晰。
