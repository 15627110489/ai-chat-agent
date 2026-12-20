# 类 ChatGPT 多模型自由配置 Agent — 开发方案与实施文档

> 项目目录：`J:\ai-chat-agent`  
> 技术栈：**React (Vite + TypeScript + Tailwind)** + **Python (FastAPI + SQLite + LiteLLM)**  
> 配合工具：**Codex CLI**（根目录已预置 `AGENTS.md`，启动 `codex` 会自动加载）

---

## 一、架构总览

```mermaid
flowchart LR
    UI["React + Vite 前端<br/>类 ChatGPT 对话 · 模型配置 · 插件管理"] -->|"REST + SSE"| API["FastAPI 后端"]
    API --> DB[("SQLite<br/>providers / sessions / messages / presets / plugins")]
    API --> CS["chat_service.py<br/>上下文编排 · 多步 Tool Loop"]
    CS --> LR["llm_router.py<br/>LiteLLM 统一模型路由"]
    CS --> PM["plugins/ (V2)<br/>OpenAPI Actions · MCP · 本地 Python"]
    LR --> M1["OpenAI / Claude / Gemini"]
    LR --> M2["OpenAI 兼容接口 (DeepSeek / 中转站 / vLLM)"]
    LR --> M3["本地 Ollama"]
```

### 为什么选这套架构
1. **模型彻底解耦**：通过 LiteLLM 统一 100+ 模型提供商与任意 OpenAI 兼容接口，不受单一厂商绑定。
2. **数据 100% 本地可控**：SQLite 单文件持久化，搭配 Ollama 可完全离线运行。
3. **平滑演进到完整 Agent**：Python 后端天然契合后续接入 MCP、OpenAPI 插件、LangGraph、RAG 与本地沙箱。

---

## 二、分阶段功能规划（对标 ChatGPT 取舍）

### V1（核心可用 MVP）
- **多模型自由配置**：
  - Provider 增删改查（支持 `openai` / `anthropic` / `gemini` / `ollama` / `openai_compatible`）。
  - 自定义 `base_url`、`api_key`（脱敏展示、留空不覆盖、支持 `env:VAR`）、自定义模型列表。
  - 常见厂商一键预设模板 + **连通性测试（显示延迟与报错）**。
- **类 ChatGPT 对话体验**：
  - 左侧多会话管理（新建、切换、自动命名、重命名、删除）。
  - 顶部模型切换下拉框（按 Provider 分组，会话中可随时切换模型）。
  - SSE 流式打字机输出 + Markdown/GFM 表格/代码高亮/一键复制 + **停止生成**。
  - **思考链折叠展示**（兼容 DeepSeek-R1 / Claude / Gemini 的 `reasoning_content`）。
  - **重新生成 / 编辑重发**（简化版消息重试与修改重发）。
  - **角色预设（轻量版 GPTs）**：保存常用 System Prompt 与默认参数（Temperature）。

### V2（插件与 Agent 能力）
统一抽象 `ToolAdapter` 接口，三种插件共用同一套 Tool Calling 调度循环与前端折叠展示卡片：
1. **ChatGPT 同款 OpenAPI Actions 插件**：粘贴 OpenAPI (Swagger) Schema + 鉴权信息，自动转为 HTTP 工具。
2. **MCP 标准插件**：支持 `stdio` 本地进程与 `HTTP/SSE` 远程服务，复用海量现成开源工具（文件、数据库、联网搜索、浏览器等）。
3. **本地 Python 轻插件**：在 `backend/app/plugins/local/` 放入 `.py` 文件，用装饰器注册工具，启动自动加载。
4. **安全与兼容**：模型级 `supports_tools` 开关 + 高危工具执行前前端弹窗确认（Human-in-the-loop）。

### V3（按需扩展）
- 图片多模态上传、文档解析与本地 RAG、Docker Python 代码沙箱、跨会话长期记忆（Memory）。

---

## 三、推荐目录结构

```text
J:\ai-chat-agent\
├── AGENTS.md                        # Codex CLI 持久开发规范
├── docs/
│   └── DEVELOPMENT_PLAN.md          # 本文档
├── start.ps1                        # Windows 一键启动脚本
├── backend/
│   ├── requirements.txt
│   ├── app/
│   │   ├── main.py                  # FastAPI 入口、CORS、生命周期初始化 DB
│   │   ├── db.py                    # SQLite 建表与异步操作
│   │   ├── schemas.py               # Pydantic 模型
│   │   ├── routers/
│   │   │   ├── providers.py         # Provider CRUD + 连通性测试
│   │   │   ├── presets.py           # 角色/System Prompt 预设
│   │   │   ├── chat.py              # Session CRUD + SSE 流式对话
│   │   │   └── plugins.py           # (V2) 插件管理路由
│   │   ├── services/
│   │   │   ├── llm_router.py        # LiteLLM 路由与模型名映射
│   │   │   └── chat_service.py      # 上下文编排、思考链透传、Tool Loop
│   │   └── plugins/                 # (V2) OpenAPI / MCP / Local Python 适配器
│   └── tests/
└── frontend/
    ├── package.json
    ├── vite.config.ts               # /api 代理到 http://127.0.0.1:8000
    └── src/
        ├── api/client.ts            # REST + SSE 客户端
        ├── types/index.ts
        ├── components/
        │   ├── Sidebar.tsx
        │   ├── ModelSelector.tsx
        │   ├── ChatView.tsx
        │   ├── MessageItem.tsx      # Markdown / 代码复制 / 思考链折叠 / 重生成
        │   ├── ProviderModal.tsx
        │   └── PresetModal.tsx
        └── App.tsx
```

---

## 四、数据模型与核心 API 契约（V1）

### SQLite 表结构
- `providers`: `id`, `name`, `provider_type`, `base_url`, `api_key`, `models_json`, `supports_tools`, `is_enabled`, `created_at`, `updated_at`
- `presets`: `id`, `name`, `description`, `system_prompt`, `default_temperature`, `created_at`, `updated_at`
- `sessions`: `id`, `title`, `provider_id`, `model`, `system_prompt`, `temperature`, `created_at`, `updated_at`
- `messages`: `id`, `session_id`, `role`, `content`, `reasoning_content`, `provider_id`, `model`, `created_at`

### 核心接口
| 方法 | 路径 | 说明 |
| --- | --- | --- |
| `GET/POST` | `/api/providers` | 获取列表（Key 脱敏）/ 新增 Provider |
| `PUT/DELETE` | `/api/providers/{id}` | 更新（Key 留空不覆盖）/ 删除 Provider |
| `POST` | `/api/providers/{id}/test` | 测试模型连通性并返回延迟（ms） |
| `GET/POST/PUT/DELETE` | `/api/presets` | 角色预设 CRUD |
| `GET/POST` | `/api/sessions` | 获取会话列表 / 新建会话 |
| `GET/PATCH/DELETE` | `/api/sessions/{id}` | 会话详情（含消息）/ 更新配置 / 删除 |
| `POST` | `/api/sessions/{id}/chat` | SSE 流式对话（支持 `content`, `provider_id`, `model`, `temperature`, `truncate_from_message_id`） |

> 注：`truncate_from_message_id` 用于优雅实现「编辑历史消息重发」与「重新生成」：后端删除该节点及之后的旧消息再重新生成。

---

## 五、给 Codex CLI 的分步开发提示词

在 `J:\ai-chat-agent` 目录打开终端运行 `codex`，按以下步骤逐一推进（每步完成后确认测试通过再进入下一步）：

### Step 1：后端骨架 + Provider 与 Preset 管理
```text
请先阅读 AGENTS.md 和 docs/DEVELOPMENT_PLAN.md，然后初始化 backend/ 目录：
1. 创建 backend/requirements.txt（fastapi, uvicorn[standard], aiosqlite, litellm, pydantic, httpx, pytest, pytest-asyncio）。
2. 实现 backend/app/db.py，按文档创建 providers、presets、sessions、messages 四张表。
3. 实现 backend/app/schemas.py 和 backend/app/services/llm_router.py：
   - 严格按 AGENTS.md 规范处理 openai_compatible（openai/ 前缀）、ollama（ollama/ 前缀）、env: 前缀 API Key、自定义 api_base。
   - 提供 test_provider_connection(provider, model) 方法，返回成功状态、延迟毫秒数或明确报错。
4. 实现 providers.py 和 presets.py 路由（注意 API Key 脱敏和更新留空不覆盖）。
5. 实现 main.py 并编写 pytest 单元测试（mock LiteLLM），安装依赖并运行 pytest 全部通过。
```

### Step 2：会话管理与 SSE 流式对话（含思考链与重发）
```text
继续完善 backend/：
1. 实现 backend/app/services/chat_service.py：
   - 支持读取会话历史 + system_prompt，调用 llm_router.stream_chat() 流式输出。
   - 同时提取 delta.reasoning_content（发 reasoning 事件）和 delta.content（发 delta 事件）。
   - 支持 truncate_from_message_id 参数，实现编辑重发与重新生成。
   - 流正常结束或客户端中断时，持久化已生成的 content 和 reasoning_content；新会话首条消息自动取前 20 字作为 title。
2. 实现 backend/app/routers/chat.py 并挂载到 main.py。
3. 编写 backend/tests/test_chat.py（mock 流式输出，测试 SSE 事件顺序、思考链存储、truncate 重生成），运行 pytest 全部通过。
```

### Step 3：前端工程 + 模型与预设配置界面
```text
初始化 frontend/（Vite + React + TypeScript + Tailwind CSS）：
1. 配置 vite.config.ts 将 /api 代理到 http://127.0.0.1:8000。
2. 实现 src/types/index.ts 和 src/api/client.ts（REST 接口 + fetch/ReadableStream/AbortController SSE 读取器）。
3. 实现 Sidebar.tsx、ProviderModal.tsx（含 OpenAI/Anthropic/Gemini/DeepSeek/Ollama/自定义兼容一键模板、模型标签管理、测试连接按钮）、PresetModal.tsx（角色预设管理）。
4. 运行 npm run build 确保无 TypeScript 或打包错误。
```

### Step 4：类 ChatGPT 对话界面联调
```text
完善前端核心对话界面：
1. 实现 ModelSelector.tsx：顶部按 Provider 分组切换模型，未配置时引导打开 ProviderModal。
2. 实现 ChatView.tsx 和 MessageItem.tsx：
   - Markdown / GFM 表格 / 代码块语法高亮与一键复制。
   - 思考链折叠面板（reasoning_content 实时流式展示，生成完毕默认可折叠）。
   - 支持停止生成、单条用户消息编辑重发、助手消息重新生成。
   - 支持快速选择角色预设或临时调整 System Prompt / Temperature。
3. 运行 npm run build 验证通过。
```

### Step 5：一键启动脚本与端到端验证
```text
收尾与验证：
1. 在根目录创建 start.ps1（Windows PowerShell 脚本，一键启动 FastAPI 8000 与 Vite 5173）和 README.md。
2. 运行后端全量 pytest 和前端 npm run build，确保全部通过。
3. 启动后端做一次端到端接口冒烟测试（创建 Provider -> 创建 Session -> 验证 Key 脱敏 -> 清理测试数据）。
```

### Step 6（V2 可选）：接入插件体系
V1 跑通后，再在 `docs/` 下新建 `V2_PLUGINS_SPEC.md`，按需逐步让 Codex CLI 接入：
- `OpenAPIActionAdapter`（ChatGPT Actions 风格）
- `MCPAdapter`（连接本地/远程 MCP Server）
- `LocalPythonAdapter`（本地 `.py` 轻插件）
