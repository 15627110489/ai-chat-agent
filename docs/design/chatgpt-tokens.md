# 最新版 Codex + ChatGPT 桌面端视觉设计 Token 标准（V2.0 Light-First）

> **核心死锁区文件**：`docs/design/chatgpt-tokens.md` 与 `apps/web/src/core/styles/tokens.css` 同步维护。修改须附带 `--allow-core RFC-003`。
> **完整界面拓扑与交互状态机**：请同步阅读 `docs/architecture/03-product-ui-design.md`。

## 1. 默认主题与核心色板

- **默认主题**：`light`（`:root, [data-theme="light"]`），同时完整支持 `[data-theme="dark"]` 暗色模式。
- **主画布与侧栏**：`--bg-canvas: #FFFFFF`（Dark `#191919`）、`--bg-sidebar: #F9F9F9`（Dark `#121212`）。
- **用户消息冰蓝气泡**：`--bg-user-bubble: #EAF2FF`（Dark `#1E3A5F`），圆角 `--radius-xl: 18px`，超过 `120px` 自动渐变折叠并提供 `显示更多 ∨`。
- **皇家蓝主操作色**：`--accent-primary: #1D63ED`（Dark `#2B6FF5`），用于 `32px` 圆形发送/停止按钮与 5 节点推理滑块激活轨道。
- **高权限沙盒警示色**：`--accent-sandbox-write: #DC4C3E`（Dark `#F87171`），用于工作区可写/完全访问权限盾牌。
- **极简无框组件约定**：
  - 思考链（`ReasoningCard`）：零边框、零灰底，单行 `--text-tertiary` `12.5px` `用时 X.X秒 ›`，展开后仅保留左侧 `2px solid var(--border-strong)` 竖线。
  - Markdown 表格：零外框、零竖线、零表头灰底，仅保留 `1px solid var(--border-subtle)` 横向底边线。
  - 底部悬浮输入框（`ChatComposer`）：`--radius-composer: 22px`，`1px solid var(--border-default)`，`--shadow-composer`，严禁渲染横跨全窗口的 `border-top` 分割线。

## 2. 工程死锁红线

1. `apps/web/src/features/**` 严禁硬编码 `#hex`、`rgb()`、`hsl()`，一律使用 `var(--*)`。
2. 所有动态计时、分支计数（`1 / 2`）、行号、Token 统计必须挂载 `.tabular-nums`。
3. 严禁渲染未接通后端/Store/IPC 的假按钮、假菜单或占位图标；未开发区域一律 `return null` 留白。
