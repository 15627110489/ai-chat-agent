# OpenAI Codex Desktop (REA 深度解析) vs `ai-chat-agent` 全量差距分析与对齐路线图

> **依据来源**：结合 `I:\dsh_workspace\research\` 下已有的静态分析报告：
> - `chatgpt-rea-20261030\README.md`（OpenAI.Codex `26.1027.3384.0` 桌面端逆向架构分析）
> - `codex-re-20261101\README.md`（`codex.exe` Agent 运行时与 8 个官方内置插件拆解）
> - `agent-workspace-research\01-项目空间结构.md`（层级指令链 `AGENTS.md`、渐进式 Skills、项目隔离记忆）
> - `agent-workspace-research\02-提示词优化.md`（XML 结构化 Agent 系统提示词与防幻觉工具策略）

---

## 一、核心真相：你截图里的不是普通 ChatGPT 网页版，而是四层架构的 **OpenAI Codex Desktop**

`OpenAI.Codex (26.1027.3384.0)` 由四层协同构成，而我们当前 `ai-chat-agent` 目前只完成了「Web 壳层 + 基础工具调用循环」：

| 架构层级 | OpenAI Codex Desktop 实际构成 | `ai-chat-agent` 现状 | 差距评估 |
| :--- | :--- | :--- | :--- |
| **1. 桌面与交互层** | Electron/Owl + Vite React Webview、`node-pty` 内嵌交互终端、`yjs` CRDT 协作画布、LSP、`git-worker`、`@parcel/watcher` 文件监听、多窗口 `detached-window` | 已完成 Codex 风格浅色三栏 UI（侧边栏/对话/右栏 Outputs+Sources）、Canvas 分屏预览、多模型/推理强度/审批模式切换 | **视觉已对齐 75%，工程交互组件（Git Diff 面板、内嵌终端、文件变更实时监听、一键用 VS Code/资源管理器打开）缺失** |
| **2. Agent 运行时 (`codex.exe`)** | 106 项 `ConfigToml` 配置、三档 `sandbox_mode`、`approval_policy`、`auto_review`、`hooks`（Stop/SubagentStop/Interrupt）、渐进式 `skills`、`memories`、`goals`、`multi_agent_v2`（子 Agent 派发/Fork/Handoff）、`context_management` | 已有 `approval_mode`（ask/auto/read_only）、多轮并行 Tool Calling、HITL 确认、160k 上下文截断、基础树形分支 | **缺少：`AGENTS.md` 自动分层发现、`skills/` 渐进式加载、项目级隔离记忆、Hooks 生命周期拦截、Multi-Agent 子任务/会话 Fork** |
| **3. 8 个官方内置插件** | `browser`、`chrome`、`computer-use` / `unified-computer-use`、`codex-app-tools`、`visualize`、`deep-research`、`latex` + 外部 IDE 启动器（VS Code/Cursor/Zed/JetBrains/Terminal） | 已有 `workspace_tools`（读/写/搜/命令）、`web_search`、`code_interpreter`、`image_gen`、`memory`、MCP（stdio/SSE）、OpenAPI、本地 Python 热重载 | **缺少：Deep Research 深度研究工作流、Visualize 交互图表/数据看板、Codex App Tools（跨会话/Fork/子 Agent）、LaTeX 渲染/导出、内置浏览器预览与外部 IDE 联动** |
| **4. 指令链与提示词体系** | 全局 → 仓库根 → 子目录逐级发现 `AGENTS.md` / `AGENTS.override.md`（上限 32 KiB）；项目独立记忆空间；XML `<role>/<goal>/<tool_policy>` 强制「先读后改、改完必验」 | 仅支持手动填写 Project Instructions + 全局混用的 `memories` 表；缺少标准化 Agent 系统提示词 | **核心体验差距最大：进入项目空间后 Agent 不会自动读项目规范与 Skills，且记忆跨项目串味** |

---

## 二、逐项差距清单与本地可落地评估

| 序号 | Codex 能力模块 | 当前状态 | Web+Python 本地落地可行性 | 优先级 |
| :---: | :--- | :---: | :--- | :---: |
| 1 | **`AGENTS.md` / `CLAUDE.md` 自动层级发现** | 未实现 | 100% 可落地（后端扫描 `workspace_path` 向上/向下规则文件，上限 32 KiB 自动注入） | **P0** |
| 2 | **XML 结构化 Codex Agent 系统提示词** | 未实现 | 100% 可落地（内置 `<role>/<goal>/<tool_policy>` 策略：先读后改、改后验证、严禁臆造路径） | **P0** |
| 3 | **渐进式 `skills/` 技能加载（`SKILL.md`）** | 未实现 | 100% 可落地（首轮仅注入 name+description 目录，新增 `read_skill` 工具按需读取正文） | **P0** |
| 4 | **项目隔离记忆（Per-Project Memory）** | 全局混用 | 100% 可落地（`memories` 增加 `project_id`，区分全局记忆 vs 当前项目记忆，UI 支持切换查看） | **P0** |
| 5 | **Git Worker 工具 + 右栏 Diff 审查面板** | 未实现 | 100% 可落地（新增 `git_status` / `git_diff` / `git_log` / `git_commit` 工具 + 右栏 `Changes` 标签页展示实时红绿 Diff） | **P0** |
| 6 | **一键用外部工具打开项目（VS Code / 资源管理器 / 终端）** | 未实现 | 100% 可落地（后端白名单命令拉起 `code` / `explorer` / `wt`） | **P0** |
| 7 | **Deep Research 多轮深度研究模式** | 未实现 | 100% 可落地（内置 `deep_research` 工具/模式：自动拆子问题 → 并行搜索与抓取 → 生成带引用的长文报告写入右栏 `Outputs` + `Sources`） | **P1** |
| 8 | **内嵌交互式终端（Terminal Drawer）** | 未实现 | 100% 可落地（FastAPI WebSocket + `pywinpty`/子进程交互流 + 前端 xterm.js 底部抽屉终端） | **P1** |
| 9 | **Multi-Agent 子任务 & 会话 Fork (`codex-app-tools`)** | 未实现 | 100% 可落地（新增 `spawn_subagent` 工具 + 会话一键 Fork 为新分支会话） | **P1** |
| 10 | **Hooks 生命周期系统（PreToolUse / PostToolUse / Stop）** | 未实现 | 100% 可落地（在 `chat_service.py` 工具调用前后及回合结束触发可配置命令/校验脚本） | **P1** |
| 11 | **Visualize 交互式图表输出** | 仅 Mermaid/HTML | 100% 可落地（右栏 Outputs 支持 ECharts/Chart.js/HTML 交互式数据图表卡片） | **P2** |
| 12 | **系统级 WFP 驱动网络隔离 / 桌面键鼠 CUA** | 未实现 | 需 Windows 系统服务或专用桌面控制插件（可后续通过独立 MCP Server 接入） | **P3** |

---

## 三、分批落地实施计划（Spec-Driven）

### Batch A：Codex Agent 核心大脑与工程工作台（最高体感提升）
1. **指令链与提示词升级**
   - 绑定 `workspace_path` 后，自动发现并注入 `AGENTS.md` / `AGENTS.override.md` / `CLAUDE.md`（上限 32 KiB）。
   - 注入 Codex 风格 XML 系统提示词（`Read before write`、`Validate before finishing`、工具使用约束）。
   - 扫描工作区 `.agents/skills/*/SKILL.md` 与全局技能目录，实现**渐进式披露**（首轮注入技能清单 + 提供 `read_skill` 工具按需展开）。
2. **项目级隔离记忆**
   - `memories` 表新增 `project_id` 字段（兼容旧数据），项目内对话自动按「当前项目记忆 + 全局记忆」分层注入，`save_memory` 支持指定作用域。
3. **Git 工程面板 & 外部工具联动**
   - 后端新增 `git_status`、`git_diff`、`git_log`、`git_commit` 工具及 `/api/projects/{id}/git-status`、`/api/projects/{id}/open-in` 接口。
   - 右栏（RightRail）新增 **Changes（Git Diff）** 与 **Project Info（已加载的 AGENTS.md / Skills 状态）**，并在项目顶部增加「在 VS Code / 资源管理器 / 终端打开」按钮。

### Batch B：Codex 内置强力插件与多智能体
1. **Deep Research 插件**：多步研究编排，自动聚合网页来源至 `Sources`、产出结构化研究报告至 `Outputs`（支持导出 Markdown / DOCX）。
2. **会话 Fork & Subagent 委派**：对齐 `codex-app-tools`，支持一键 Fork 当前会话到新线程，并允许主 Agent 调用 `delegate_subagent` 并行调研。
3. **Hooks 系统**：支持项目级 `.codex/hooks.json` 或设置面板配置 `PreToolUse` / `PostToolUse` / `Stop` 钩子。
4. **内嵌终端抽屉**：基于 WebSocket 的工作区底部终端，实时执行与查看项目命令。
