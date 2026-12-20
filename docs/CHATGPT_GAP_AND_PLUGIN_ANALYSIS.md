# ChatGPT 与当前工程（AI Chat Agent）全维度深度对比分析报告

> **文档目的**：客观、细致、不回避短板地对比 **ChatGPT 官方完整产品工程** 与 **当前本地工程（`J:\ai-chat-agent`）** 在**端到端核心流程、界面与交互功能、插件与工具生态、底层工程架构**四个维度的真实差距，并给出可执行的逐项追平路线图。  
> **分析基准**：当前代码库已完成 V1 MVP + 002 M1–M4（11 项后端测试通过，前端构建通过）。

---

## 0. 总体差距评估总览（Executive Summary）

如果把 ChatGPT 官方体验作为 **10 分** 基准，当前工程各维度真实得分与核心短板如下：

| 维度 | 当前得分 | 核心现状 | 与 ChatGPT 的核心鸿沟 |
| --- | :---: | --- | --- |
| **1. 基础多模型对话与流式输出** | **7.5 / 10** | 支持 5 类 Provider、LiteLLM 路由、SSE 流式、思考链折叠 | 缺少自动上下文窗口压缩、断线续传、跨模型“切换模型重生成” |
| **2. 视觉质感与交互细腻度** | **5.5 / 10** | 已改为炭黑/浅色主题与居中 Hero 输入框 | 缺少微动效、拖拽浮层、斜杠命令 `/`、右侧 Sources 抽屉、移动端抽屉、对话中草稿自动保存 |
| **3. 树状分支与会话管理** | **6.5 / 10** | 已实现 `< 1/N >` 分支切换、置顶、归档、导出、Projects | 缺少对话内全文搜索高亮、分享只读视图、批量管理、项目专属主页视图 |
| **4. 多模态与文件处理** | **5.0 / 10** | 支持图片 Vision + PDF/文本/代码提取 | 缺少 Word/Excel/PPT 解析、大图缩放灯箱、大文件自动分块摘要、音视频附件 |
| **5. Canvas / Artifacts 协同编辑** | **4.0 / 10** | 右侧分屏可预览 HTML/SVG 与手改代码 | 缺少**双向 AI 协同**（选中代码局部提问/改写、版本 Diff、快捷操作如“加注释/修 Bug/转语言”、Mermaid/React JSX 直接运行） |
| **6. 联网搜索（Web Search）** | **4.0 / 10** | DuckDuckGo HTML 抓取 + 可选 Tavily + 工具卡片链接 | 无查询自动拆解、无正文内联角标 `[1]` 悬停卡片、无右侧 Sources 侧栏、无 Deep Research 多步深度调研 |
| **7. 代码解释器（Code Interpreter）** | **4.5 / 10** | 子进程跑 Python + 捕获 PNG/SVG 图表 | **无状态**（每轮重启进程丢失变量）、无持久工作区文件浏览器、无 CSV/DataFrame 交互式表格、非容器强隔离 |
| **8. 插件生态（MCP / OpenAPI / Local）** | **4.5 / 10** | 有统一 `ToolAdapter`、表单增删改与基础探测 | MCP 为短连接起停（非长驻 Session、无 Resources/Prompts/日志）、OpenAPI 缺 YAML/OAuth2/可视化调试器、无插件商店/一键安装 |
| **9. 长期记忆与自定义 GPTs / RAG** | **5.5 / 10** | 有 Memory CRUD + BM25 本地 RAG + 增强 Preset | Memory 不会自动从对话静默提取更新（无“Memory updated”提示）、RAG 为纯词法检索（无向量语义检索）、GPTs 缺对话式 Builder |
| **10. 语音、生图与工程可靠性** | **4.0 / 10** | 浏览器 STT/TTS + 手动切「画图」模式 + Token 统计 | 无实时双工语音、生图未接入 Agent 自动工具循环、无局部改图、前端无虚拟滚动、无 E2E 测试 |

---

## 一、端到端核心流程全链路对比（End-to-End Flows）

### 流程 1：首次打开与新建对话流程

```mermaid
flowchart LR
    subgraph ChatGPT["ChatGPT 官方流程"]
        A1[进入即聚焦输入框] --> A2[自动继承上次模型+能力标签]
        A2 --> A3[支持 / 命令、拖拽文件、粘贴截图、按住语音]
        A3 --> A4[发送后自动异步生成精准语义标题]
    end
    subgraph Current["当前工程流程"]
        B1[进入后创建/加载默认空会话] --> B2[未配模型时需弹窗手动填表单]
        B2 --> B3[支持粘贴/拖拽/按钮，无 / 命令]
        B3 --> B4[首条消息硬截取前 20 字符作标题]
    end
```

**具体差距**：
1. **自动命名机制**：ChatGPT 会用轻量模型异步总结对话意图（如“Python 异步重试函数设计”）；当前工程只是 `content[:20]` 硬截断，遇到长句或纯图片消息标题很丑。
2. **空白会话垃圾积累**：当前工程每次点「新建对话」立即 `POST /api/sessions` 落库一条 `"新对话"`，点 5 次就会在侧边栏堆出 5 条空会话；ChatGPT 是**懒创建**（直到真正发出第一条消息才创建会话记录）。
3. **草稿自动保存**：ChatGPT 在每个会话切换时都会自动保留输入框未发送的草稿；当前工程切换会话时 `input` 状态不按会话隔离。

---

### 流程 2：消息发送 → 流式生成 → 思考链 → 中断与恢复

| 环节 | ChatGPT 官方体验 | 当前工程实现 | 缺失/问题 |
| --- | --- | --- | --- |
| **流式平滑度** | 逐词平滑渲染、不抖动、滚动时若用户向上翻阅自动停止强制滚底，并出现「回到底部 ↓」悬浮按钮 | 每次 `delta` 触发 `scrollIntoView({ behavior: 'smooth' })` | **硬伤**：长回复流式输出时，用户想往上翻看前文会被强制拉回底部！缺少「回到底部」悬浮按钮 |
| **思考链展示** | 显示实时计时 `Thought for 12 seconds` + 动态思考摘要标题（如“Analyzing edge cases...”），完成后自动折叠 | 仅显示“正在深度思考...” / “已深度思考”，无耗时统计，完成后不会自动折叠 | 缺少思考耗时、动态步骤摘要与完成后自动折叠 |
| **流式中断与刷新恢复** | 服务端后台继续或安全落库；刷新页面可重连正在生成的流（Resumable Stream） | 前端 `AbortController` 中断，服务端 `finally` 落库已生成部分 | 刷新浏览器页面后无法接管仍在后台跑的长任务 |
| **错误与重试** | 明确区分 Key 错误 / 限流 429 / 上下文超长，提供一键「重试」按钮 | 顶部红色横幅显示原始报错字符串 | 缺少报错处的就地「重试」按钮与上下文超长自动压缩提示 |

---

### 流程 3：编辑重发、重新生成与树状分支

- **ChatGPT 流程**：
  - 编辑用户消息 → 创建兄弟分支 → `< 1/2 >` 切换时自动记住该分支下最后访问的叶子路径。
  - 重新生成助手消息 → 支持点击下拉**选择换一个模型重新生成**（例如刚才用 `deepseek-chat` 答得一般，直接点「用 `deepseek-reasoner` 重试」），甚至支持并排双模型对比（A/B Compare）。
- **当前工程差距**：
  - 已实现 `< 1/N >` 分支切换，但缺少**“切换指定模型重新生成”**快捷菜单。
  - 缺少分支级联删除或“从此处分叉为新会话（Branch in new chat）”功能。

---

### 流程 4：多模态附件上传与上下文管理

- **ChatGPT 流程**：
  1. 全屏拖拽文件时出现半透明蓝色拖放覆盖层（Dropzone Overlay）。
  2. 支持图片、PDF、Word (`.docx`)、Excel (`.xlsx`)、PPT (`.pptx`)、ZIP 压缩包自动解压分析。
  3. 上传的图片点击可放大灯箱查看、支持在图片上圈选区域提问。
  4. 大文档自动判断是否走全量注入还是分块 RAG，避免直接撑爆模型 Context Window。
- **当前工程差距**：
  - 仅支持拖拽到输入框区域（无全屏 Dropzone 提示）。
  - 仅解析图片、PDF 和纯文本/代码；不支持 `.docx` / `.xlsx` / `.pptx`。
  - 直接将最多 `20,000` 字符拼接进用户消息，**没有按当前模型上下文窗口做 Token 预算控制**，多文件时极易触发上游 `context_length_exceeded`。

---

### 流程 5：Canvas / Artifacts 协同创作流程

- **ChatGPT Canvas / Claude Artifacts 流程**：
  1. 模型主动判断何时开启 Canvas（长文档、完整 HTML/React 应用、完整代码文件），流式直接写入右侧面板而非堆在聊天气泡里。
  2. 用户可在 Canvas 中**划词/选中代码行**，弹出浮窗「询问 AI / 仅修改选中部分」，AI 以 Diff 高亮方式局部更新。
  3. 右下角提供一键快捷工具轮盘：添加注释、修复 Bug、代码审查、切换语言（Python ↔ TS）、调整文档长度/语气。
  4. 支持 **React JSX / Tailwind / Mermaid / SVG / HTML / Markdown** 实时沙箱渲染与多版本回退（Undo / Redo）。
- **当前工程差距**：
  - 目前仅是一个**被动的只读预览 + 纯文本 `<textarea>` 编辑器**，必须用户手动点代码块上的 `Canvas` 按钮才能打开。
  - 修改后的代码**无法回传给对话上下文**，也没有划词局部改写、Diff 对比、React JSX 渲染和版本历史。

---

## 二、界面与交互功能逐区域精细盘点（UI & UX Matrix）

### 1. 左侧导航栏（Sidebar）

| 功能项 | ChatGPT | 当前工程 | 差距说明 |
| --- | :---: | :---: | --- |
| 侧边栏平滑折叠/展开动画 | ✅ | ⚠️ | 当前是 `if (!sidebarOpen) return null` 硬闪烁消失，缺少宽度过渡动画；窄屏/移动端缺少抽屉遮罩 |
| 新对话 / 搜索快捷键 | ✅ | ✅ | 已支持 `Ctrl+Shift+O` 和 `Ctrl+K` |
| **Projects 项目专属主页** | ✅ | ❌ | 当前点击项目只是在侧边栏做列表过滤；ChatGPT 点击 Project 会进入**项目专属工作台页**（顶部项目标题 + 中间专属输入框 + 下方该项目全部对话 + 右侧项目指令与文件管理卡片） |
| **GPTs 探索与快捷固定列表** | ✅ | ⚠️ | 当前只是底部一个“自定义 GPTs”弹窗入口；ChatGPT 在侧边栏直接列出常用的自定义 GPTs，点击直接进入该 GPT 的专属会话 |
| 会话悬浮菜单 `...` | ✅ | ⚠️ | 当前把置顶/编辑/归档/删除 4 个小图标全挤在行尾，标题稍微长一点就显得拥挤；ChatGPT 是单个 `...` 图标弹出干净菜单（分享、重命名、移入项目、置顶、归档、删除） |
| 底部设置入口 | ✅ | ⚠️ | 当前底部堆了 6 行按钮（归档/模型/GPTs/记忆/插件/设置），占了侧边栏 35% 高度！ChatGPT 底部只有**1 行紧凑用户/设置入口**，点开后通过左分栏 Settings 弹窗统一管理所有设置 |

### 2. 顶部栏（Header）

| 功能项 | ChatGPT | 当前工程 | 差距说明 |
| --- | :---: | :---: | --- |
| 模型选择器 | ✅ | ⚠️ | ChatGPT 模型下拉里每个模型都有**一句话能力说明 + 徽章（推理 / 视觉 / 快速 / 工具）**，并支持调节**推理强度（Low / Medium / High）**；当前只列出纯模型 ID |
| 临时对话模式 | ✅ | ✅ | 已支持，但缺少临时对话专属视觉氛围（ChatGPT 临时对话有明显的暗黑虚线提示卡） |
| 分享对话 / 导出 | ✅ | ⚠️ | 已支持导出 Markdown，缺导出 JSON / HTML / PDF 及复制整段对话 |
| 快捷切换模型重生成 | ✅ | ❌ | 缺失 |

### 3. 主对话区（Message Thread）

| 功能项 | ChatGPT | 当前工程 | 差距说明 |
| --- | :---: | :---: | --- |
| 助手无框排版 + 用户右胶囊 | ✅ | ✅ | 已对齐 |
| 数学公式（KaTeX） | ✅ | ✅ | 已对齐，但需兼容模型常输出的 `\[ ... \]` 和 `\( ... \)` 分隔符（`remark-math` 默认只认 `$` / `$$`，需预处理转换！） |
| Mermaid 流程图渲染 | ✅ | ❌ | 未内置 Mermaid 渲染器，目前只能显示源码 |
| **行内引用角标 `[1]` + 右侧 Sources 抽屉** | ✅ | ❌ | 当前联网结果只堆在顶部工具折叠卡片里，正文中没有可悬停预览的引用徽章，也没有右侧「来源」汇总侧栏 |
| 代码块体验 | ✅ | ⚠️ | 缺少行号切换、自动换行切换、HTML/Mermaid 一键运行预览 |
| 消息操作栏 | ✅ | ⚠️ | 已有复制、朗读、重生成、编辑、分支切换；缺少「切换模型重生成」「朗读暂停/停止按钮」「从此处新建分支会话」 |

### 4. 输入区（Composer）

| 功能项 | ChatGPT | 当前工程 | 差距说明 |
| --- | :---: | :---: | --- |
| 居中 Hero → 底部停靠平滑过渡 | ✅ | ✅ | 已实现布局切换（可补平滑动画） |
| 斜杠命令 `/` 菜单 | ✅ | ❌ | 输入 `/` 应弹出快捷指令菜单（如 `/search`、`/code`、`/image`、`/canvas`、`/preset`） |
| 语音交互 | ✅ | ⚠️ | 当前仅调用浏览器 `SpeechRecognition` 塞文本（部分浏览器或离线环境不可用），无波形动效，无对接 Whisper/TTS 模型 API |
| 工具开关与模型能力联动 | ✅ | ❌ | 当前即使选了一个**不支持 Function Calling** 的模型（如某些早期推理模型或关闭了 `supports_tools`），底部「联网 / 代码解释器 / 插件」仍可点亮但实际静默失效，缺少明确提示 |

---

## 三、插件与工具生态深度对比（核心重点）

这是工程复杂度差距最大的部分。下面把 **ChatGPT 完整工具/插件体系** 与 **当前工程 `backend/app/plugins/`** 逐一解剖对比：

### 整体插件架构对比

```mermaid
flowchart TB
    subgraph ChatGPT_Arch["ChatGPT 级插件与工具架构"]
        C_ORCH["多步 Agent 编排器<br/>并行 Tool Call · 超时重试 · 权限策略 · 状态推送"]
        C_MCP["MCP Client Manager<br/>长驻连接池 · stdio/SSE/StreamableHTTP<br/>Tools + Resources + Prompts + 实时日志"]
        C_OA["OpenAPI Actions Engine<br/>YAML/JSON 校验 · OAuth2/APIKey/Cookie<br/>单接口确认策略 · 内置调试台"]
        C_CODE["Stateful Code Sandbox<br/>持久化 Jupyter/Docker 内核<br/>文件工作区 · DataFrame 表格 · 多图表"]
        C_WEB["Web Search + Deep Research<br/>多查询拆解 · 并发抓取 · 正文角标引用<br/>右侧 Sources 抽屉"]
        C_IMG["Native Multimodal Tools<br/>生图作为 Agent Tool 自动调用 · 局部改图"]
        C_ORCH --> C_MCP & C_OA & C_CODE & C_WEB & C_IMG
    end

    subgraph Cur_Arch["当前工程插件架构"]
        P_ORCH["chat_service.py 串行循环 (最多6轮)<br/>单次 HITL 确认 · 无重试"]
        P_MCP["mcp_adapter.py<br/>每次调用冷启动子进程 · 仅 tools/list & call"]
        P_OA["openapi_adapter.py<br/>仅 JSON · 仅简单 Header · 无调试台"]
        P_CODE["code_interpreter.py<br/>一次性 subprocess · 无状态 · 无容器隔离"]
        P_WEB["web_search.py<br/>DuckDuckGo HTML 正则抓取 · 易 403/空结果"]
        P_IMG["media.py<br/>独立 REST 接口 · 未注册为 Agent Tool"]
        P_ORCH --> P_MCP & P_OA & P_CODE & P_WEB
    end
```

### 6 大插件/工具子系统逐项硬伤剖析

#### 1. MCP 标准插件（`mcp_adapter.py`）
- **当前实现**：每次 `tools/list` 或 `tools/call` 都新起一个子进程发 `initialize` + 请求后立刻 `kill`；HTTP 模式仅发普通 JSON-RPC POST。
- **核心硬伤**：
  1. **性能与状态灾难**：像 `npx -y @modelcontextprotocol/server-filesystem` 或浏览器 MCP 每次冷启动要 3–10 秒，且有状态的 MCP（如 Playwright 浏览器打开一个页面后下一步要点击）在短连接模式下**完全无法工作**！
  2. **协议覆盖不全**：只实现了 `tools/list` 和 `tools/call`，缺失 MCP 规范中的 **SSE/Streamable HTTP 长连接**、`resources/list` + `resources/read`、`prompts/list`、`notifications/tools/list_changed`。
  3. **可观测性为零**：没有 MCP Server 运行状态指示灯（Connected / Starting / Error）、重启按钮、stderr 实时日志查看器。
  4. **配置门槛高**：缺少一键导入 Claude Desktop / Cursor 标准 `mcpServers` JSON 配置的能力。

#### 2. OpenAPI Actions 插件（`openapi_adapter.py`）
- **当前实现**：要求用户手写包含 `schema` 字段的嵌套 JSON，只支持简单 `Authorization` Header，不解析 `$ref`。
- **核心硬伤**：
  1. **不支持 YAML 与 URL 自动导入**：真实世界 80% 的 OpenAPI 文档是 YAML 或一个 Swagger URL（如 `https://api.xxx.com/openapi.json`）。
  2. **不支持 `$ref` 引用展开**：绝大多数真实 OpenAPI Schema 用 `$ref: "#/components/schemas/..."` 定义参数，当前代码直接原样传给 LLM 会导致 Schema 校验失败或参数丢失！
  3. **缺少 OAuth2 鉴权与敏感度分级**：ChatGPT Actions 区分 `GET`（只读免确认）和 `POST/PUT/DELETE`（写操作需确认），并支持在插件页直接点「测试接口」查看真实返回。

#### 3. 代码解释器（`code_interpreter.py`）
- **当前实现**：每次调用在临时目录跑一次 `python run.py`，跑完目录即销毁。
- **核心硬伤**：
  1. **无会话级持久化状态**：用户第一轮加载了 `df = pd.read_csv(...)`，第二轮说“按月份分组画个折线图”，变量和中间文件全没了，只能每次重头跑。
  2. **未自动挂载用户上传的文件**：用户上传了一个 `sales.csv`，当前代码虽然注入了 `UPLOADS_DIR`，但文件名被改成了 `{uuid}.csv`，模型根本不知道真实文件名对应哪个路径！
  3. **缺少交互式输出**：无法输出可排序/筛选的表格预览、无法下载代码生成的 Excel/CSV/PDF 结果文件（只捕获了图片）。
  4. **安全隔离弱**：直接用宿主机 `sys.executable` 执行，没有 Docker 容器或受限沙箱开关。

#### 4. 联网搜索（`web_search.py`）
- **当前实现**：正则解析 `html.duckduckgo.com`（网络环境不稳定或频繁请求极易被反爬返回空结果）+ 可选 Tavily。
- **核心硬伤**：
  1. **国内/代理环境可靠性差**：应支持多搜索源自由切换与自动降级（Tavily / Brave / Serper / SearXNG 自建 / Bing / Jina Reader 网页正文提取）。
  2. **缺少引用闭环**：搜索结果应自动编号 `[1]`, `[2]`，提示词引导模型在正文加角标 `[1]`，前端把 `[1]` 渲染成可悬停显示网站 favicon/标题/摘要的胶囊，并可一键展开右侧「来源」抽屉。
  3. **缺少 Deep Research 模式**：ChatGPT 的深度研究是「拆解子问题 → 多轮并行搜索与精读 → 生成结构化长报告 + 完整参考文献」。

#### 5. 本地 Python 轻插件（`local_loader.py`）
- **当前实现**：启动时扫描 `backend/app/plugins/local/*.py` 一次（全局 `_DISCOVERED = True`）。
- **核心硬伤**：
  1. **不支持热重载**：新增或修改 `.py` 工具必须重启后端。
  2. **缺少 UI 管理和单工具测试**：用户无法在界面里看到每个本地工具的参数表单、单独启用/禁用某个工具或一键试跑。
  3. **内置实用工具太少**：只有 `get_current_time` 和 `safe_calculate`，缺少常用的本地文件读写（受限目录）、剪贴板、HTTP 请求、定时提醒等开箱即用工具。

#### 6. 生图与多模态工具（`media.py`）
- **当前实现**：前端输入框手动点亮「画图」按钮，直接调 `/api/media/images`，且**未落库到 SQLite**（刷新页面生成的图片就消失了！）。
- **核心硬伤**：
  1. **未注册为 `ToolAdapter`**：ChatGPT 中用户只需自然说“帮我画一只穿宇航服的猫”，模型会自动润色 prompt 并调用 `generate_image` 工具，生成的图持久化保存在消息里。
  2. **生图模型独立配置缺失**：当前直接用会话的聊天 Provider，但用户聊天用 DeepSeek（无生图 API），生图可能需要单独指定 OpenAI / Gemini / 硅基流动 / Flux 接口！

---

## 四、底层工程架构与可靠性差距

1. **Tool Loop 并发与稳定性**：
   - 当模型单轮返回多个 `tool_calls`（Parallel Function Calling）时，ChatGPT 并发执行；当前 `chat_service.py` 是 `for tc in pending_tool_calls:` 串行执行。
   - 工具输出过长时（如抓了一个 50KB 网页）缺少智能截断与摘要保护。
2. **上下文窗口管理（Context Window Management）**：
   - 当前无任何 Token 计数（`tiktoken`）与滑窗裁剪/自动历史摘要机制；长对话超过模型上限会直接报错崩溃。
3. **前端性能与健壮性**：
   - 长对话（100+ 消息）无虚拟滚动，Markdown + KaTeX + highlight.js 每次流式 `delta` 都在重渲染，容易掉帧。
   - **LaTeX 语法兼容 Bug**：DeepSeek / GPT-4o / Claude 经常输出 `\[ E = mc^2 \]` 和 `\( x^2 \)`，而当前 `remark-math` 默认只解析 `$$...$$` 和 `$...$`，导致大量公式直接显示原码！
   - 缺少 Playwright 端到端 UI 自动化测试。
4. **数据库与配置工程**：
   - `ALTER TABLE` 手写迁移适合初期，后续字段演进建议引入 Alembic。
   - 缺少统一结构化日志（记录每次 LLM 请求耗时、模型、Token、Tool 执行耗时与错误堆栈）。

---

## 五、精准追平 ChatGPT 的分阶段改造清单（Roadmap）

建议按**用户体感提升最大、根治核心硬伤**的顺序分 3 批推进：

### 第一批（P0 — 立刻根治最明显的体验与功能硬伤）
1. **流式与渲染体验修复**：
   - 修复流式滚动抢占（智能粘底 + 「回到底部 ↓」按钮）。
   - 修复 LaTeX `\[ \]` / `\( \)` 自动转义渲染 + 内置 **Mermaid 流程图直接渲染**。
   - 思考链增加**实时耗时统计（`已思考 6.2 秒`）**与完成后自动折叠。
   - 懒创建会话（不再产生空 `"新对话"`）+ AI 异步语义标题生成 + 按会话保存输入草稿。
2. **界面彻底瘦身对齐 ChatGPT**：
   - 侧边栏底部收拢为「设置」单入口（整合模型/记忆/插件/用量/主题/备份为统一分栏 Settings 弹窗），侧边栏腾出空间展示 **Projects + 置顶 GPTs + 历史对话**。
   - 会话操作收拢为 `...` 悬浮菜单；Project 点击进入**项目专属主页**。
   - 模型下拉显示能力标签（推理/视觉/工具）+ 助手消息支持「**换模型重新生成**」。
3. **生图持久化与工具化**：
   - 将 `generate_image` 接入 Agent Tool Loop + 支持独立配置默认生图 Provider/Model + 生图结果持久化落库。

### 第二批（P1 — 把插件与 Agent 能力真正做到生产可用）
4. **MCP Manager 长驻连接池**：
   - 改为后台常驻 MCP Client（支持 `stdio` / `SSE` / `Streamable HTTP`），支持粘贴标准 `mcpServers` JSON 一键导入、状态指示灯、重启与 stderr 日志面板、Resources & Prompts 支持。
5. **OpenAPI Actions 完整引擎**：
   - 支持 YAML / URL 导入、`$ref` 递归展开、GET/写操作分级确认、内置「单接口可视化调试台」。
6. **Stateful 代码解释器 + 文件映射**：
   - 按会话维护持久化工作目录，把用户上传的 CSV/Excel/文件以**原始文件名**软链/复制到工作区，支持输出可下载文件与表格预览。
7. **联网搜索引用闭环**：
   - 支持多搜索引擎（Tavily / Brave / Serper / SearXNG / DuckDuckGo 自动降级）+ Jina/可读性正文提取 + 正文角标 `[1]` 悬停卡片 + 右侧 **Sources 抽屉**。

### 第三批（P2 — 真正拉齐旗舰级能力）
8. **真·双向协同 Canvas**：
   - 模型自动触发 Canvas 流式写入 + 划词局部改写 + Diff 视图 + React/HTML/SVG/Mermaid 实时运行 + 版本回退。
9. **智能记忆与向量 RAG**：
   - 对话结束后台静默提取新记忆并弹出「已更新记忆」轻提示；升级本地 RAG 支持 Embedding 向量检索 + BM25 混合召回；支持 `.docx` / `.xlsx` / `.pptx` 解析。
10. **上下文窗口管理与前端虚拟滚动**：
    - `tiktoken` 精确估算 + 超长自动摘要压缩；前端流式渲染节流与长对话性能优化。
