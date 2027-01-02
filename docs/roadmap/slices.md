# 对标最新版 Codex + ChatGPT 桌面端 17 切片全景路线图（`009-ts-monorepo-core`）

> **执行铁律**：
> 1. **逐切片串行或独立 Worktree 推进**：每次只开发 1 个切片，单文件有效代码 `≤ 300` 行，零 `any` / `@ts-ignore` / `eslint-disable`。
> 2. **零假控件原则**：严禁提前在 UI 上渲染无后端 API、Zustand Store 或 Electron IPC 支撑的假按钮；每个 UI 控件只在对应切片完成全栈闭环时挂载。
> 3. **机器门禁必过**：每个切片提交前必须跑通 `pnpm harness:check -- --ui`（涉及死锁区契约/Token 时传 `--allow-core RFC-00X`），产出绿灯 `.artifacts/review-card.md`。

## 已完成基线切片（`S01–S10`）

| 编号 | 切片名 | 状态与能力摘要 |
| :--- | :--- | :--- |
| **S01** | `design-tokens` | ✅ 已完成：双主题 `tokens.css` 与焦点环基础设施 |
| **S02** | `sidebar-modes` | ✅ 已完成：`ChatGPT` / `Codex` 模式状态、`Pinned` / `Projects` / `Recent` 分组 |
| **S03** | `composer-slider` | ✅ 已完成：5 档推理强度状态、临时对话开关、IME 中文选词防误发 |
| **S04** | `slash-tools` | ✅ 已完成：`/` 斜杠工具菜单与内联胶囊标签 |
| **S05** | `stream-scroll` | ✅ 已完成：思考耗时计时、`48px` 滚轮打断自动吸底、回到底部圆钮 |
| **S06** | `canvas-diff` | ✅ 已完成：可拖拽右侧协作栏、在线可编辑 Canvas 与红绿 Split Diff |
| **S07** | `projects` | ✅ 已完成：项目 CRUD、`workspace_path` 绑定、防越界文件列表与系统提示词隔离 |
| **S08** | `memory` | ✅ 已完成：长期记忆 CRUD、置顶记忆注入与临时对话旁路 |
| **S09** | `mcp-plugins` | ✅ 已完成：MCP Server 配置管理、探活 API 与高风险工具提示 |
| **S10** | `electron-desktop` | ✅ 已完成：`apps/desktop` Electron 宿主、`Alt+Space` Quick Chat 与 `X-Desktop-Token` 鉴权 |

## 新版客户端全功能对齐队列（`S11–S17`）

| 编号 | 切片名 | 核心授权 | 目标能力（100% 对齐最新版桌面客户端全流程） | 主要改动范围 |
| :--- | :--- | :--- | :--- | :--- |
| **S11** | `light-desktop-reskin` | `RFC-003` | ✅ **纯前端最新浅色视觉换肤（零假控件）**：Light 默认主题、`Codex ⌄` 无框下拉与双模式侧栏过滤、文件夹无竖线缩进树（超 5 条 `展开显示`）、`#EAF2FF` 冰蓝长消息折叠气泡、无框 `用时 X秒 ›` 思考链、无竖线表格、`22px` 悬浮输入框、右下 5 节点蓝色滑块上弹浮层、`#DC4C3E` 沙盒盾牌、`#1D63ED` 皇家蓝发送圆钮 | `apps/web/src/core/styles/`、`apps/web/src/core/components/`、`apps/web/src/features/{sidebar,composer,chat-stream,canvas}/` |
| **S12** | `fullpage-settings-and-models` | `RFC-004` | ✅ **全窗口双栏设置页与会话级模型切换器**：将设置弹窗升级为带 `← 返回` 与搜索框的全屏双栏设置页；新增 `GET /api/providers/models` 与单轮 `model` 参数落库；右下滑块浮层底部挂载真实模型选择器；相邻两轮模型变化时自动渲染 `模型已从 A 更改为 B` 分割线 | `packages/contracts/`、`apps/server/src/core/`、`apps/web/src/features/{settings,composer,chat-stream}/` |
| **S13** | `desktop-chrome-and-capture` | `RFC-005` | ✅ **Electron 无边框自定义菜单栏与截屏直传**：桌面无边框顶栏集成真实可用的 `< >` 视图前进后退与 `文件 / 编辑 / 视图 / 帮助` 菜单（缩放、全屏、打开目录、快捷键面板）；`+` 菜单挂载真实 `截屏` 动作并通过 `/api/attachments` 自动生成缩略图芯片 | `packages/contracts/src/core/desktop.ts`、`apps/desktop/src/`、`apps/web/src/features/desktop-chrome/` |
| **S14** | `plus-skills-slash-mentions` | `no` | ✅ **`+` 技能菜单、`/` 全指令面板与 `@` 工作区引用**：升级 `+` 菜单整合文件上传、截屏与已启用 MCP/Skills 列表；扩展 `/` 指令（`/MCP`、`/状态`、`/权限`、`/新聊天`、`/推理`、`/分支`）；输入 `@` 检索并挂载当前项目真实文件与历史会话上下文 | `apps/server/src/features/projects/`、`apps/web/src/features/{slash-tools,mentions}/` |
| **S15** | `project-empty-and-sandbox-tiers` | `RFC-005` | ✅ **项目专属空状态与三档沙盒权限体系**：选中项目新建对话时居中展示线框立方体 + `我们应该在 <项目名> 中做些什么？` 及输入框上方 `最近对话 ⌄`、`📁 <工作区> ⌄` 胶囊；打通 `read_only` / `workspace_write` / `danger_full_access`（`完全访问` + 深色风险提示浮层）三档真实沙盒映射 | `packages/contracts/src/core/chat.ts`、`apps/server/src/core/engine/`、`apps/web/src/features/{projects,composer}/` |
| **S16** | `split-workspace-panels` | `RFC-006` | ✅ **右侧 `2×2` 面板启动器与多标签分屏工作台**：右上角滑出 `新建` 启动抽屉（`浏览器` / `终端` / `文件` / `编辑器` 2×2 磁贴）；支持多标签页与 `向右拆分 / 向下拆分 / 最大化 / 关闭面板`；接通受控内嵌浏览器视图与工作区受限命令执行终端 | `packages/contracts/src/core/desktop.ts`、`apps/desktop/src/`、`apps/server/src/features/terminal/`、`apps/web/src/features/workbench/` |
| **S17** | `plugins-hub-and-share` | `no` | ✅ **全窗口插件目录中心与会话快照分享弹窗**：侧边栏与 `/关联应用` 进入全窗口 `插件` 目录（分类检索、预设 MCP 模板一键安装与探活管理）；顶栏右上角解锁 `分享` 按钮，弹出含冰蓝气泡摘要预览的卡片并导出独立只读 HTML 会话快照 | `apps/server/src/features/{mcp,share}/`、`apps/web/src/features/{mcp,share}/` |
