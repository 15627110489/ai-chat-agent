# S15: 项目专属空状态（立方体引导 + 上下文胶囊）与三档沙盒权限闭环

- **切片名**：`project-empty-and-sandbox-tiers`
- **目标**：对标最新版客户端录屏（00:43–00:45 与 01:25–01:29），实现选中项目新建对话时的专属空状态（线框立方体图标 + `我们应该在 <项目名> 中做些什么？` + 输入框正上方的 `最近对话 ⌄` 与 `📁 <项目名> ⌄` 快速切换胶囊），并完整打通 `@openai/codex-sdk` 的第三档 `danger_full_access`（`完全访问`）沙盒映射与橙红警示提示浮层。
- **Touch-Core**：`yes (RFC-005)`（授权在 `packages/contracts/src/core/chat.ts` 的 `SandboxModeSchema` 中纳入 `'danger_full_access'`）

## 验收标准

1. **三档沙盒权限全栈闭环（`packages/contracts`、`codexEngine.ts`、`features/composer/`）**：
   - `SandboxModeSchema` 支持 `'read_only' | 'workspace_write' | 'danger_full_access'` 三档枚举，`codexEngine.ts` 精确映射至 Codex SDK 的 `'read-only' | 'workspace-write' | 'danger-full-access'`，并在服务端日志记录当前轮次沙盒级别。
   - 输入框左下角沙盒按钮点击弹出三档权限选择菜单（非点击盲切）：
     - `只读沙盒`（浅灰锁图标：仅允许读取与分析代码，禁止修改文件）
     - `默认权限 · 工作区可写`（允许在当前绑定项目目录内读写与运行受控构建）
     - `完全访问`（点亮 `--accent-sandbox-write` `#DC4C3E` 橙红盾牌图标，悬停或选中时显示深色胶囊风险说明：`代理无需请求确认即可编辑工作区外的文件并访问网络`）。
2. **项目专属空状态与上下文胶囊（`features/projects/` & `MessageList.tsx`）**：
   - 当当前处于空对话（无消息节点）且已关联 `activeProjectId` 时：
     - 居中渲染极简几何线框立方体 SVG 图标（`36px`）与大标题 `我们应该在 <project.name> 中做些什么？`（未关联项目时保持 `有什么可以帮你的？`）。
     - 在悬浮输入框正上方左对齐渲染两个真实可交互胶囊：
       1. `最近对话 ⌄`：点击弹出该项目下最近 5 条历史会话列表，点击任一条直接跳转续聊；若该项目暂无历史对话则显示“暂无该项目历史对话”。
       2. `📁 <project.name> ⌄`：点击弹出全部已创建的项目列表与 `+ 新建项目` 入口，支持在发第一句话前一键切换目标项目工作区。
3. **测试与门禁**：
   - 单测覆盖三档 `SandboxMode` 到 Codex SDK 参数映射及项目空状态标题/胶囊切换逻辑。
   - `pnpm harness:check -- --allow-core RFC-005 --ui` 全绿。
