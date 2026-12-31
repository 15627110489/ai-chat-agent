# Codex 风格 Diff 审查对齐与 P0/P1 缺陷修复

## 1. 背景

基于 [Codex工作台交互与验收.md](./Codex工作台交互与验收.md) 中记录的实测问题与 Codex Desktop 审查体验对比，本轮集中修复后端可靠性问题并升级前端 Diff 审查面板。

## 2. Diff 与代码审查对齐（后端 + 前端）

### 后端 (`backend/app/plugins/git_tools.py`, `backend/app/routers/projects.py`)
- 新增 `scopes["all"]` 视图（基于 `git diff HEAD` 与 `numstat`，无 `HEAD` 时合并暂存/未暂存），同时保持 `scopes["unstaged"]` / `scopes["staged"]` 100% 向后兼容。
- 统计未跟踪文件（`??`）的文本行数与二进制检测，汇总至 `additions` / `total_additions`。
- 修复内联 Diff 截断边界计算（`idx + 1 if idx >= 0 else 0`），单范围上限提升至 `120_000` 字符。
- `get_file_git_diff` 支持 `scope` 取值为 `staged` / `unstaged` / `all` / `None`，未跟踪文件检测改用 `git status --porcelain=v1 -z -uall`，正确处理含空格、引号、中文的路径以及空文件（返回 `(empty file)`）。
- `POST /api/projects/{id}/auto-review`：
  - 读取并附加全局设置 `code_review_instructions`。
  - 优先选用已启用的 `codex_sdk` Provider（否则选用最近更新的启用 Provider），失败时如实返回 `ok: false, status: "failed", reviewed_files: 0`，绝不伪造成功。
  - 返回 `ok`、`status`、`model`、`total_files`、`reviewed_files`、`truncated`、`error`、`report_markdown`。

### 前端 (`SplitDiffView.tsx`, `rail.css`, `RightRail.tsx`, `App.tsx`)
- 修复 `parseUnifiedDiffByFile`：仅在首个 `@@` hunk 行之前解析 `--- `/`+++ ` 头，兼容 Git 引号转义路径。
- 新增 **词级/字符级行内差异高亮**（LCS，`diff-word-del` / `diff-word-add`），单栏与并排模式均支持。
- 新增多语言语法高亮（TS/JS/Python/CSS/JSON/HTML-XML/Bash/Markdown/YAML/Rust/Go/SQL）与暗色模式 `hljs` 配色。
- 审查范围支持 **全部变更 (`all`) / 未暂存 (`unstaged`) / 已暂存 (`staged`)**，带精确文件计数。
- 工具栏新增 **全部暂存 / 全部取消暂存** 与 **AI 审查** 按钮（审查报告自动在右栏打开，失败展示真实原因）。
- 文件状态徽标（`新增` / `修改` / `删除` / `部分暂存`）与行级评论 `Ctrl/Cmd+Enter` 快捷提交。
- 修复 `LazyPatch` 缓存失效问题（绑定 `fileRevision` + 文件统计指纹），对话结束时自动刷新当前项目 Git 状态。

## 3. P0/P1 稳定性修复

1. **`RunCommandTool` 子进程树终止** (`backend/app/plugins/workspace_tools.py`)：
   - 改用可取消的 `subprocess.Popen`（独立进程组）。
   - `CancelledError` / `TimeoutError` 时强制清理整棵子进程树（Windows 使用 `taskkill /F /T /PID`，POSIX 使用 `os.killpg`），防止停止任务后子进程继续写入文件。
2. **自动化任务失败状态修正** (`backend/app/services/automation_service.py`)：
   - 解析 `stream_chat_turn` 产出的 SSE 帧，遇到 `type == "error"` 时将 `last_status` 记为 `error:...`，不再误报为 `completed`；取消时记为 `cancelled`。
3. **未绑定工作区工具收紧** (`backend/app/services/chat_service.py`)：
   - 仅当会话绑定了有效 `workspace_path` 时才自动附加 `"workspace"` 工具集，避免未选项目时默认暴露应用源码目录。
