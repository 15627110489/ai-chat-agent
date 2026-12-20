# AI Chat Agent — 类 ChatGPT 多模型自由配置 Agent

本地运行的类 ChatGPT 多模型自由配置 Web 应用，采用 **React (Vite + TypeScript + Tailwind CSS)** + **Python (FastAPI + SQLite + LiteLLM)** 架构，遵循 **Spec-Driven Development (Spec Kit)** 开发。

## 核心功能（V1 MVP）

- **多模型自由配置**：支持 `openai`、`anthropic`、`gemini`、`ollama`、`openai_compatible`（DeepSeek / 中转站 / vLLM），内置一键厂商模板、API Key 脱敏展示、留空不覆盖、`env:ENV_VAR` 环境变量解析、连通性测试（返回延迟 ms 或明确报错）。
- **类 ChatGPT 流式对话**：左侧多会话管理（新建、切换、自动命名、重命名、删除）、顶部按 Provider 分组切换模型、SSE 实时流式输出、Markdown / GFM 表格 / 代码块高亮与一键复制。
- **思考链折叠展示**：自动识别并实时流式展示 `reasoning_content`（兼容 DeepSeek-R1 / Claude / Gemini），支持折叠与展开。
- **灵活对话控制**：支持停止生成（保留已生成内容）、重新生成、任意历史消息编辑并重发。
- **角色预设（轻量版 GPTs）**：管理常用 System Prompt 与默认 Temperature，并可在会话中一键应用或临时调整。

## 快速启动

### 1. 安装依赖

```powershell
# 后端
cd backend
python -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt

# 前端
cd ..\frontend
npm install
```

### 2. 一键启动（Windows）

在项目根目录运行：

```powershell
.\start.ps1
```

- 后端 API：`http://127.0.0.1:8000`（健康检查 `GET /api/health`）
- 前端界面：`http://127.0.0.1:5173`

## 测试与构建验证

```powershell
# 后端单元测试（Mock LiteLLM）
cd backend
.\.venv\Scripts\python.exe -m pytest -v

# 前端 TypeScript 检查与生产构建
cd ..\frontend
npm run build
```

## 演进路线

- **V1（已完成）**：多模型路由 + 类 ChatGPT 流式对话 + 思考链 + 角色预设。
- **V2（预留 `backend/app/plugins/`）**：统一 `ToolAdapter` 接入 OpenAPI Actions、MCP 标准插件与本地 Python 轻插件。
- **V3**：多模态图片上传、本地 RAG、Docker 代码沙箱与跨会话记忆。
