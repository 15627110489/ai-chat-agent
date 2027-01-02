# 方案二：类 ChatGPT 桌面智能体系统架构方案（V3 桌面端完整定稿版）

> **适用对象**：技术负责人、产品与架构评审、前后端与桌面端工程实现（Codex CLI / 开发者）
> **代码基线**：`15627110489/ai-chat-agent` 分支 `009-ts-monorepo-core`（已完成 Phase 0 + Phase 1 微内核底座）
> **核心目标**：以 **纯 TypeScript 全栈 Monorepo + Electron 原生桌面壳 + 微内核垂直切片 + `@openai/codex-sdk` 单引擎 + 万物皆 MCP**，高还原 **90%–95%** 2026 年底统一版 ChatGPT + Codex 桌面客户端体验，并原生具备本地代码工作树、Split Diff、嵌入式受控浏览器与悬浮伴随窗能力。

---

## 1. 架构定位与能力边界（对齐 2026 年底统一桌面端）

### 1.1 一句话架构定义（30 秒讲法）

整套系统采用**“五层纯 TS 架构：Electron 安全宿主壳（`apps/desktop`）+ 极薄 React 视觉壳（`apps/web`）+ Zod 共享契约（`packages/contracts`）+ 本地鉴权微内核（`apps/server`）+ Codex/MCP 执行底座”**。应用层彻底砍掉自研 Tool Loop，用微内核管住会话消息树、前缀稳定上下文管线和本地安全鉴权；所有类 ChatGPT 功能与工程工作台能力一律拆成 `≤ 300` 行的独立垂直切片按插槽拼装，既支撑本地原生体验，又让 AI 能按“方案一”逐切片无人值守迭代。

### 1.2 类 ChatGPT 桌面端能力还原度与取舍边界

| 能力域 | 目标还原度 | 技术落地方式与明确边界 |
| :--- | :--- | :--- |
| **统一双模式壳（ChatGPT + Codex）** | **95%–100%** | 顶栏无边框交通灯/窗口控制避让，侧边栏顶部一键切换 `ChatGPT` 对话模式与 `Codex` 工程任务/Worktree 模式 |
| **核心对话、推理滑块与树形分支** | **95%–100%** | 5 档推理强度滑块（`Instant`→`Pro`）、`/` 斜杠工具菜单、Temporary Chat 临时无痕对话、思考链折叠、流式吸底手动打断、停止留半成品、`< 1/2 >` 分支切换 |
| **桌面独占伴随体验** | **90%–95%** | 全局快捷键（`Option+Space` / `Alt+Space`）唤起 **Quick Chat 悬浮窗**（一键转主窗续聊）、**Appshots 活跃窗口/区域截图**直传上下文、系统托盘常驻 |
| **Projects + 本地工程工作台** | **100%+（超越网页版）** | 项目隔离指令与记忆 + 直连本地 Git 仓库 / Worktrees、实时文件树、Codex Split Diff 逐块审阅与内置 PTY 终端 |
| **右侧协作栏（Canvas + 内嵌浏览器）** | **90%–95%** | 右栏统一承载 Canvas 代码/文档实时预览、Split Diff 对比，以及基于 Electron `WebContentsView` 的隔离分区受控浏览器 |
| **Memory 三层记忆与个性化** | **85%–90%** | 置顶静态前缀（`≤ 15` 条保缓存）+ Memory MCP 按需检索/写入 + `onTurnCompleted` 异步提炼（Temporary Chat 强制旁路） |
| **MCP 插件、Skills 与联网/生图** | **80%–90%** | 原生 MCP Server 透传 + Progressive Skills（按需展开 `SKILL.md`）+ 内置 Bridge MCP（适配 OpenAPI / 本地 TS 脚本） |
| **明确砍掉的非目标（防范围蔓延）** | **不做（0%）** | ① 实时全双工语音/视频通话（WebRTC 端到端音视频）；② OS 级跨应用无障碍树读取（Work with Apps）；③ 全桌面键鼠无人接管（Computer Use） |

---

## 2. 五层全景系统架构图

```mermaid
flowchart TB
    subgraph Desktop["0. 原生桌面宿主层 apps/desktop (Electron Main + Preload + WebContentsView)"]
        DMain["Electron 主进程<br/>动态空闲端口拉起 apps/server · 生成单次启动 X-Desktop-Token<br/>无边框主窗 + Quick Chat 悬浮窗 · 全局快捷键 · 系统托盘<br/>desktopCapturer 窗口截图 (Appshots) · 右栏 WebContentsView 受控浏览器"]
        DPreload["安全桥接层 preload.ts (死锁区)<br/>contextIsolation:true · sandbox:true · nodeIntegration:false<br/>仅暴露强类型 window.desktopApi 白名单"]
        DMain <-->|"受控 IPC 通道"| DPreload
    end

    subgraph Web["1. 前端渲染层 apps/web (React 18 + Vite 6 + Tailwind 4 + TS)"]
        WCore["极薄聊天壳 src/core/<br/>tokens.css 视觉死锁变量 · 核心 Store (仅存会话ID/消息树/流式态)<br/>5通道消息树渲染 · SSE Zod校验 · 四大 UI Slot 插槽注册表"]
        WFeat["前端垂直切片 src/features/ (独立 Store + API，禁互导)<br/>sidebar · composer · slash-tools · canvas · projects · memory · mcp · terminal"]
        WFeat -. "按插槽挂载 (侧栏模式 / 工具栏 / 右侧协作栏 / 设置页)" .-> WCore
    end

    subgraph Contracts["2. 共享契约层 packages/contracts (Zod + TypeScript 双重校验)"]
        CCore["核心死锁区 src/core/<br/>MessagePart (5通道) · SSEEvent · ErrorCode · Chat/Session · DesktopApi"]
        CFeat["切片自治区 src/features/*.ts<br/>projects · memory · mcp · canvas · worktrees ..."]
    end

    subgraph Server["3. 本地微内核服务层 apps/server (Node 22 + Fastify 5 + Drizzle SQLite)"]
        SCore["极薄微内核 src/core/<br/>仅绑定 127.0.0.1 + X-Desktop-Token 鉴权钩子 · 单会话 TurnLock<br/>Drizzle 5核心表 (策略A) · 前缀稳定 ContextContributor 管线<br/>AgentEngine 防腐层 · 多路 SSE 总线 &amp; dev.jsonl · onTurnCompleted 异步总线"]
        SFeat["后端垂直切片 src/features/ (自带 schema.ts &amp; 内存库单测，禁互导)<br/>projects · memory · mcp · canvas · workspace-git · automations"]
        SFeat -. "registerFeature: 路由 / Contributor / 后置监听" .-> SCore
    end

    subgraph Runtime["4. 执行与本地直连底座（AI 推理闭环与 UI 毫秒服务彻底分家）"]
        Codex["A. AI 推理与工具执行底座 (零自研 Tool Loop)<br/>Phase 1: @openai/codex-sdk 直连  |  Phase 2: 常驻 codex app-server (stdio JSON-RPC)<br/>原生 OS 沙盒 + Git Worktree 隔离 + 标准 MCP + Progressive Skills + Bridge MCP"]
        Direct["B. 工作台 UI 直连服务 (不绕大模型，毫秒响应)<br/>REST / WS：文件树 · Git Split Diff · PTY 终端 · 附件落盘<br/>(强制 path.resolve 工作区边界校验)"]
    end

    DPreload <-->|"window.desktopApi"| WCore
    WCore <-->|"REST + SSE (携带 X-Desktop-Token)"| CCore
    WFeat <-->|"切片契约"| CFeat
    CCore <-->|"边界 safeParse"| SCore
    CFeat <-->|"切片 Schema"| SFeat
    SCore -->|"AgentEngine 接口"| Codex
    SFeat -->|"本地直连"| Direct
```

---

## 3. 单回合（One Turn）与桌面伴随窗运行时序

```mermaid
sequenceDiagram
    autonumber
    actor User as 用户 (主窗口 / Quick Chat)
    participant Desk as Electron Preload & Main
    participant Web as apps/web 极薄壳
    participant API as Fastify 微内核 & TurnLock
    participant DB as Drizzle SQLite (WAL)
    participant Pipe as ContextContributor 管线
    participant Eng as AgentEngine (Codex / Mock)
    participant Bus as onTurnCompleted 异步总线

    opt 用户按下 Option+Space 并点击 Appshots 截窗
        User->>Desk: 唤起 Quick Chat + 截取目标应用窗口
        Desk-->>Web: 返回截图 PNG Buffer → 上传 POST /api/attachments
    end

    User->>Web: 输入消息 (可选 /Skill、推理档位、Temporary Chat)
    Web->>API: POST /api/sessions/:id/chat (带 X-Desktop-Token + Zod 校验)
    API->>API: 校验 Token，生成 turnId，获取 sessionId 互斥锁 (冲突返 409)

    alt Temporary Chat 临时无痕模式
        API->>Pipe: 跳过静态记忆注入，标记 ephemeral=true 不落长期库
    else 标准持久会话
        API->>DB: 写入 user 消息节点 (parent_id)，判定续聊或分叉 (策略A)
        API->>Pipe: 按 priority 10→90 组装前缀稳定指令与激活 MCP 列表
    end

    API->>Eng: runTurn(TurnInput + reasoningEffort, AbortSignal)

    loop 实时多路复用 SSE 流式推送
        Eng-->>API: status / reasoning / delta / tool_call / tool_result / canvas_patch
        API-->>Web: 经 SSEEventSchema 校验后实时推送帧
    end

    alt 用户点击 Stop 中断生成
        Web->>API: POST /api/sessions/:id/abort
        API->>Eng: 触发 AbortSignal 终止底层流
        API->>DB: finally 落库已生成的非空半成品 parts (非临时会话)
    else 正常生成完毕
        Eng-->>API: done (codex_thread_id + usage)
        API->>DB: 写入 assistant 多通道消息，更新 active_leaf_id & codex_thread_id
        API-->>Web: 推送 done 帧 (含真实 message_id 与 token 统计)
        API--)Bus: 异步触发 onTurnCompleted (临时会话跳过记忆提炼)
        Bus--)DB: 后台自动生成会话标题 / 异步提炼记忆
    end
    API->>API: finally 释放 sessionId 互斥锁
```

---

## 4. 七大核心架构模块深解

### 4.1 Electron 原生宿主层（`apps/desktop`）与本地零信任通信

本地桌面 Agent 最大的安全隐患是：**一旦本地后端固定监听 `127.0.0.1:8000` 且无鉴权，用户浏览器里打开的任何恶意网页都能通过跨站请求驱使本地 Codex 执行 Shell 命令**。为此 `apps/desktop` 采用以下硬隔离设计：

1. **动态端口 + 单次启动随机 Token**：打包态下 Electron 主进程通过 `port = 0` 向操作系统申请空闲端口，并在内存生成 32 字节随机 `DESKTOP_AUTH_TOKEN` 注入 `apps/server` 子进程环境变量，再通过 `preload.ts` 安全传递给渲染层。`apps/server` 在生产桌面模式下强制校验请求头 `X-Desktop-Token`（开发态 `MOCK_ENGINE=1` 可显式豁免以便 Playwright 直连）。
2. **双窗口协同（Main Window + Quick Chat）**：
   - **主窗口**：默认 `1280×820`（最小 `960×640`），无边框隐藏原生标题栏（顶栏高 `44px`，macOS 左留 `78px` 交通灯区，Windows 右留 `138px` 控制钮区）。
   - **Quick Chat 伴随窗**：全局快捷键切换显隐，宽 `640px`、圆角 `16px`、置顶无边框；与主窗口共享同一个本地 `apps/server`，按 `Cmd/Ctrl+Enter` 即可带着当前 `sessionId` 秒切回主窗口展开三栏深度工作。
3. **右栏内嵌 `WebContentsView` 受控浏览器**：不使用容易崩溃且受 `X-Frame-Options` 限制的 `<iframe>`，由 Electron 主进程将独立 `WebContentsView`（使用隔离 Session 分区 `persist:workspace-browser`，禁用 Node 权限）动态贴合到前端 `right-rail` 容器上报的矩形坐标区域，实现本地开发预览与网页查阅。

### 4.2 微内核 + 垂直切片自治 + 四大 UI Slot 插槽

- **后端微内核（`apps/server/src/core/`，已在 `009` 分支就绪）**：严格限制在 HTTP 骨架、SQLite 5 张核心表、单会话 `turnLock`、`ContextContributor` 管线、`AgentEngine` 接口、`turnBus` SSE 总线、`devLogger`（`data/logs/dev.jsonl`）与 `onTurnCompleted` 异步总线。所有新增业务能力一律进 `apps/server/src/features/<name>/`。
- **前端极薄壳（`apps/web/src/core/`）**：`core/store/useChatCoreStore.ts` 永远只存 **当前会话 ID、消息树与激活分支、流式接收状态** 三项数据；视觉层统一绑定 `core/styles/tokens.css`。所有前端切片各自维护独立 Zustand Store，通过四大标准插槽接入主界面：
  1. `sidebar-panel`：挂载 `ChatGPT`（Pinned / Projects / Recent）与 `Codex`（Active Tasks / Worktrees）双模式导航面板；
  2. `composer-toolbar`：挂载 5 档推理强度滑块、`/` 斜杠菜单、Temporary Chat 开关、Appshots 截窗按钮；
  3. `right-rail-tab`：挂载 Canvas 预览、Split Diff 审阅器、内嵌浏览器控制栏、文件树；
  4. `settings-tab`：挂载 Provider 端点、Memory 管理、MCP 插件开关、桌面快捷键设置。

### 4.3 `AgentEngine` 单引擎防腐层与双阶段演进

仅 `apps/server/src/core/engine/**` 允许导入底层 SDK，对外只暴露 `checkStatus()` 与 `runTurn(input, signal)`：

- **调试与视觉门禁态（`MockAgentEngine`，已就绪）**：`MOCK_ENGINE=1` 时毫秒级确定性回放 `/mock-reasoning`、`/mock-tools`、`/mock-canvas`、`/mock-error` 四大标准剧本。
- **生产态演进路线**：
  - **阶段 1（当前 `009` 已就绪）**：`CodexSdkEngine` 直接封装 `@openai/codex-sdk` 的 `startThread / resumeThread / runStreamed`，并将事件映射为契约层标准 `SSEEvent`，同时透传 `reasoningEffort`（映射前端 5 档滑块）。
  - **阶段 2（性能与长任务增强）**：升级为常驻 `codex app-server` 子进程池（stdio JSON-RPC 双向通道，对齐 OpenAI 官方桌面端架构），彻底消除单轮冷启动开销，并原生支持 Codex 模式下的长耗时后台任务与断线重连。

### 4.4 5 通道树形消息模型与“策略 A”分支对齐（已在 `009` 分支落地）

- **5 通道结构化 `MessagePart`**：`text`、`reasoning`、`tool`、`canvas_patch`、`attachment`，前后端共享 Zod Schema 零漂移。
- **策略 A 线程同步**：常规追问直接 `resumeThread(codex_thread_id)` 复用底层上下文缓存；当用户触发**编辑历史消息重发、重新生成、或通过 `< 1/2 >` 切换到另一分支继续提问**时，SQLite 在对应 `parent_id` 下挂载新兄弟节点，自动沿当前分支回溯提取纯净对话历史（剥离历史冗长 `reasoning` 块），启动全新 Codex Thread 并回写新 `codex_thread_id`。
- **中断保护**：点击停止触发 `AbortController`，`finally` 块保证已流式吐出的非空半成品消息完整落库，不丢字、不锁死会话。

### 4.5 前缀稳定分层上下文管线（保活 Prompt Caching）

所有切片通过实现 `ContextContributor` 按固定优先级向 `developerInstructions` 注入内容，确保高稳定静态内容永远置顶命中模型前缀缓存，高频变动内容永远垫底：

| 优先级 | 层级 | 注入内容 | 缓存稳定性 |
| :--- | :--- | :--- | :--- |
| **Priority 10** | 全局系统层 | 核心行为准则、安全边界与 Markdown/代码输出规范 | 永久稳定 |
| **Priority 20** | 用户画像层 | 个性化偏好 + 置顶核心记忆（上限 `15` 条；Temporary Chat 模式跳过） | 跨会话稳定 |
| **Priority 25** | 技能索引层 | 已启用 Progressive Skills 的 `name + 一句话触发描述` 轻量目录 | 会话级稳定 |
| **Priority 30** | 项目工作区层 | 当前所属 `Project` 的专属指令、绑定本地仓库路径与 Git 分支摘要 | 项目内稳定 |
| **Priority 80–90** | 单轮动态层 | 本轮 `/` 指令展开的完整 `SKILL.md`、局部文件选区、RAG 片段 | 逐轮变化（置尾） |

### 4.6 AI 工具底座与工作台 UI 直连服务彻底分家

- **给 AI 用的执行通路**：Codex 原生沙盒（`read-only` / `workspace-write`）+ 标准 MCP Server 原生透传 + Progressive Skills + 内置 Bridge MCP（把用户配置的 OpenAPI / 本地 TS 脚本动态包装为标准 MCP 工具）。
- **给人类 UI 用的直连通路（绝不绕行大模型）**：右侧栏的文件树浏览、Git Worktree 状态、Split Diff 行级对比、一键 Apply/Revert 补丁、内置 PTY 终端与本地附件读取，全部由对应后端切片通过本地 REST / WebSocket 毫秒级直供。

### 4.7 数据持久化（Drizzle SQLite）与 6 条自动化安全红线

- **存储底座**：`better-sqlite3` + Drizzle ORM（开启 `WAL` 与外键约束；Vitest 全部使用 `:memory:` 内存库实现毫秒级隔离并发测试）。微内核死锁 5 表（`providers`、`sessions`、`messages`、`attachments`、`settings`），业务切片各自维护自治表（`projects`、`memories`、`mcp_servers`、`automations`）。
- **6 条自动化安全红线（全部由 `*.security.test.ts` 永久锁死）**：
  1. `apps/server` 强制仅绑定 `127.0.0.1`，拒绝任何公网网卡监听。
  2. 桌面生产态所有 `/api/*` 请求强制校验单次启动随机 `X-Desktop-Token`，阻断本地网页跨站调用。
  3. Provider API Key 支持 `env:VAR_NAME`，查询接口强制掩码脱敏（`sk-****1234`），更新留空绝不覆盖原密钥。
  4. 自定义模型端点仅通过子进程运行参数与临时环境变量注入，**严禁改写用户本机 `~/.codex/config.toml`**；`/api/codex/status` 严禁泄露用户邮箱与个人账号 ID。
  5. 所有本地文件/Git/附件直连 API 强制执行 `path.resolve` 工作区根目录前缀校验，越界一律拦截并返回 `ERR_CORE_PATH_TRAVERSAL`。
  6. Electron 窗口强制 `contextIsolation: true`、`sandbox: true`、`nodeIntegration: false`，拦截页面内未知导航，外部链接仅允许 `https:` / `mailto:` 经 `shell.openExternal` 打开。

---

## 5. 全栈 Monorepo 目标目录拓扑（基于 `009` 分支演进）

```text
ai-chat-agent/
├── AGENTS.md                          # 【死锁区】≤150行全局工程宪法与上下文路由地图
├── eslint.config.mjs                  # 【死锁区】≤300行 / 禁any / 禁跨切片 / 禁硬编码色值
├── playwright.config.ts               # 【死锁区】MOCK_ENGINE=1 双服务联动与独立测试库配置
├── .husky/
│   └── commit-msg                     # 【死锁区】结构化 Commit 与 5 个 Trailer 强校验钩子
├── e2e/
│   └── ui-verify.spec.ts              # 链路 C 四剧本回放 + 双主题×双视口截图与零溢出断言
├── docs/
│   ├── design/chatgpt-tokens.md       # 【死锁区】2026年底 ChatGPT 桌面端视觉规范唯一真源
│   └── roadmap/slices.md              # 垂直切片迭代队列清单
├── specs/                             # 单切片按需加载 Spec (做完归档)
├── packages/contracts/src/
│   ├── core/                          # 【死锁区】chat / message / sse / errors / desktop
│   └── features/                      # 【自治区】sidebar / composer / projects / memory / mcp ...
├── apps/server/src/
│   ├── core/                          # 【微内核-已就绪】http / db / context / engine / events / routes
│   └── features/                      # 【自治区】projects / memory / mcp / canvas / workspace-git ...
├── apps/web/src/
│   ├── core/                          # 【极薄壳-已就绪】styles/tokens.css / store / api / slots / components
│   └── features/                      # 【自治区】sidebar / composer / slash-tools / canvas / projects ...
└── apps/desktop/src/                  # 【原生桌面宿主层】
    ├── main/                          # server生命周期托管 / 主窗与QuickChat / 快捷键 / Appshots / WebContentsView
    ├── preload.ts                     # 【死锁区】最小白名单 contextBridge (window.desktopApi)
    └── security/                      # Token生成 / URL协议白名单 / 窗口安全策略单测 (*.security.test.ts)
```

---

## 6. 基于 `009-ts-monorepo-core` 的分阶段交付里程碑

| 阶段 | 当前状态 | 核心交付范围 | 自动化验收标准（对齐方案一 V4） |
| :--- | :--- | :--- | :--- |
| **Phase 0 & 1：微内核与极薄壳底座** | **已在 `009` 分支完成** | Monorepo、核心契约、Drizzle 5 表、`CodexSdkEngine`、`MockAgentEngine`、`turnLock`、策略 A 消息树、`dev.jsonl`、基础聊天壳与 9 套 Vitest | `pnpm verify`（`< 3s`）与 `pnpm --filter @app/web build` 全绿 |
| **Phase 2.0：方案一门禁闭环合入** | **启动包已就绪** | 合入 `chatgpt-tokens.md`、`tokens.css`、`.husky/commit-msg`、`playwright.config.ts`、`e2e/ui-verify.spec.ts` 与 ESLint 色值禁令 | `pnpm test:ui` 自动跑通 4 个 `/mock-*` 剧本并产出 Dark/Light 四宫格零报错截图 |
| **Phase 2.1：ChatGPT 核心视觉与交互对齐** | 待按切片派发（`S02–S06`） | 侧边栏 `ChatGPT`/`Codex` 切换与分组、5 档推理滑块、Temporary Chat、`/` 斜杠工具菜单、流式吸底手动打断、右栏 Canvas & Split Diff | 每个切片独立分支/Worktree 开发，过盲审与四宫格截图对比，L1 30 秒快审合入 |
| **Phase 2.2：上下文、记忆与生态切片** | 待按切片派发（`S07–S09`） | `projects`（项目隔离指令+本地仓库绑定）、`memory`（三层记忆+管理面板）、`mcp`（MCP 探活面板+高危工具二次确认） | 后端内存 SQLite 单测 100% 覆盖隔离边界；完成第 1 轮“每 5 切片反漂移巡检” |
| **Phase 3：Electron 桌面宿主与伴随体验** | 待提交 RFC 落地（`S10+`） | `apps/desktop` 无边框窗口、动态端口+`X-Desktop-Token`、`Option+Space` Quick Chat 悬浮窗、Appshots 截窗、右栏 `WebContentsView` 浏览器、可选常驻 `codex app-server` | 6 条 `*.security.test.ts` 全绿；Windows/macOS 打包启动即用，Web 与 Desktop 双端测试全通 |
