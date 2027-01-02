# S12: 全窗口双栏设置视图、会话级模型选择器与跨模型变更分割线

- **切片名**：`fullpage-settings-and-models`
- **目标**：对标最新版客户端录屏（00:25–00:30 与 00:54–00:59），将局促的 `SettingsModal` 升级为带 `← 返回` 与搜索过滤的全窗口双栏设置视图；打通后端可用模型列表查询与单轮 `model` 选择落库；在输入框右下角浮层内集成“上滑块 + 下模型选择”组合面板，并在消息流相邻两轮模型实际变化时自动渲染 `模型已从 A 更改为 B` 分割线。
- **Touch-Core**：`yes (RFC-004)`（授权最小扩展 `packages/contracts/src/core/{chat,message}.ts`、`apps/server/src/core/db/schema.ts`、`apps/server/src/core/engine/types.ts`）

## 验收标准

1. **契约与数据库幂等迁移（`RFC-004`）**：
   - `ChatStreamRequestSchema` 支持可选 `model?: string`；`MessageNodeSchema` 支持可选 `model_id?: string | null`。
   - SQLite 初始化时对 `messages` 表执行幂等列检查（若无 `model_id` 列则自动 `ALTER TABLE messages ADD COLUMN model_id TEXT`），确保旧会话库无缝升级。
   - 新增 `GET /api/providers/models`：汇总当前已配置 Provider 的可用模型清单与当前默认模型 ID（不泄露任何 API Key 明文）。
   - `chatService.ts` 与 `codexEngine.ts` / `mockEngine.ts`：单轮请求传入 `model` 时优先使用该模型执行，并将本次实际使用的模型名写入助手消息节点的 `model_id` 列。
2. **全窗口双栏设置视图（`features/settings/`）**：
   - 点击侧边栏底部“设置”按钮时，主界面切换为全窗口双栏设置页（按 `Esc` 或点击左上角 `← 返回` 立即回到原聊天位置，会话与输入草稿零丢失）。
   - 左导航栏（宽 `240px`，底色 `--bg-sidebar`）：顶部为 `← 返回` 按钮与 `搜索设置…` 实时过滤框；下方按真实已开发能力分组渲染：`应用`（常规与默认模型、外观明暗主题）、`数据与隐私`（个性化指令、已保存的记忆 `MemorySettingsTab`）、`集成`（MCP 服务器配置与探活 `McpSettingsTab`），以及现有的 `模型端点 (Providers)`。**未开发的账户计费/归档/自动化假分组严禁渲染**。
   - 右内容区（底色 `--bg-canvas`）：居中单列 `max-width: 680px`，采用 `1px solid var(--border-subtle)` 极简横向分割线排布表单行。
3. **右下角“5 档滑块 + 模型切换”组合浮层（`features/composer/`）**：
   - 输入框右下角触发按钮显示 `<当前模型简称> <思考档位> ⌄`（如 `GPT-5.4 高 ⌄`）。
   - 点击弹出的浮层上半部为 S11 的 5 节点皇家蓝推理强度滑块，下半部以 `1px solid var(--border-subtle)` 分隔展示当前可用模型选择列表（选中项打 `✓`），切换后更新 `useComposerStore.selectedModel`。
4. **真实数据驱动的模型变更分割线（`MessageList.tsx`）**：
   - 遍历当前激活分支的助手消息序列：仅当上一条助手消息与当前助手消息均存在非空 `model_id` 且两者不相等时，在当前轮次正上方渲染居中极细横线提示 `模型已从 <prevModel> 更改为 <currModel>`；同一模型连续对话时绝不渲染多余分割线。
5. **测试与门禁**：
   - 新增服务端内存 SQLite 单测验证 `model_id` 持久化、旧表迁移与 `/api/providers/models` 脱敏返回。
   - 新增前端单测覆盖设置项关键字搜索过滤与模型变更分割线触发条件。
   - `pnpm harness:check -- --allow-core RFC-004 --ui` 全绿。
