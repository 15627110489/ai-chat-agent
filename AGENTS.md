# AGENTS.md

## 项目定位
本仓库用于开发一个本地运行的**类 ChatGPT 多模型自由配置 Agent**（Web 应用），核心目标是：
- **V1（MVP）**：多模型提供商自由配置（Provider / Base URL / API Key / Model）+ 类 ChatGPT 流式对话 + 思考链折叠展示 + 重生成/编辑重发 + 自定义角色预设。
- **V2（插件与 Agent 化）**：统一工具与插件体系（兼容 ChatGPT 风格 OpenAPI Actions、MCP 标准插件、本地 Python 轻插件）+ 工具调用折叠展示 + 高危操作确认。

## 技术栈约定
- **后端**：Python 3.11+、FastAPI、Uvicorn、aiosqlite、Pydantic v2、LiteLLM、pytest
- **前端**：React 18+、TypeScript、Vite、Tailwind CSS、lucide-react、react-markdown、remark-gfm、rehype-highlight
- **数据库**：本地 SQLite（`backend/data/app.db`，启动时自动建目录与建表）

## 关键工程规范
1. **LiteLLM 统一路由规范**
   - `provider_type == "openai_compatible"`：传给 LiteLLM 的模型名必须加 `openai/` 前缀（如 `openai/deepseek-chat`），并同时传入 `api_base` 与 `api_key`。
   - `provider_type == "ollama"`：模型名加 `ollama/` 前缀，传入 `api_base`（默认 `http://localhost:11434`）。
   - `api_key` 支持 `env:ENV_VAR_NAME` 语法，运行时通过 `os.getenv` 解析，避免明文落盘。
2. **安全与脱敏规范**
   - 所有查询 Provider 的接口必须对 `api_key` 脱敏返回（如 `sk-****1234`）。
   - 更新 Provider 时，若 `api_key` 为空字符串或 `None`，必须保留原 Key 不覆盖。
3. **流式协议规范**
   - 对话接口 `POST /api/sessions/{id}/chat` 使用 SSE（`text/event-stream`），每帧 `data: <json>\n\n`。
   - 事件类型统一：`reasoning`（思考过程增量）、`delta`（正文增量）、`tool_call` / `tool_result`（V2 插件预留）、`done`、`error`。
4. **分层与扩展边界**
   - `backend/app/services/llm_router.py`：仅负责 LiteLLM 路由、模型名映射与连通性测试。
   - `backend/app/services/chat_service.py`：负责上下文拼装、流式编排、落库，以及后续 V2 插件/Tool Calling 循环。
   - `backend/app/plugins/`：预留 V2 插件适配层（OpenAPI Actions / MCP / 本地 Python 工具统一抽象为 `ToolAdapter`）。

## 变更与验证要求
- 遵循 **Spec-Driven Development**：每个新功能先在 `docs/` 或变更文档中写明接口/数据结构，再写代码。
- 后端改动后必须运行 `pytest` 全部通过。
- 前端改动后必须运行 `npm run build` 确保无 TypeScript 和打包错误。
