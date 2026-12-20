# Official ChatGPT (2025–2026) 全功能精准盘点与 `ai-chat-agent` 剩余差距总表

> **调研依据**：基于 `openai.com` / `chatgpt.com` 官方文档对 ChatGPT Web + Desktop 全量用户功能的逐项核对（非 DSH 内部笔记），并与当前 `j:\ai-chat-agent` 代码逐项交叉验证。

---

## 一、已对齐的 ChatGPT 核心能力（无需返工）
- 多模型切换、流式输出、思考过程折叠、消息编辑重发与树形分支 `< 1/N >`
- 临时对话（Temporary Chat）、右上角 `Share` / `Temporary` + `...` 极简顶栏
- 7 页签官方 ChatGPT 设置（`General` / `Notifications` / `Personalization` 双框+风格 / `Speech` / `Connected apps` / `Data controls` + `Models & API`）
- Projects 项目空间（独立指令 + 项目文件 RAG + 项目隔离记忆）
- Custom GPTs 预设、长期记忆（Memory CRUD & 开关）、Automations 后台定时任务
- 联网搜索、Deep Research + DOCX 导出、Python 代码解释器、文生图、MCP / OpenAPI 插件

---

## 二、官方 ChatGPT 仍缺失的 6 项核心功能（精确到具体交互）

| 序号 | ChatGPT 官方功能 | 当前 `ai-chat-agent` 现状 | 差距说明与 `005` 落地设计 |
| :---: | :--- | :--- | :--- |
| **1** | **Library（媒体图片库）** | 侧边栏无 Library，生成的图片散落在历史消息里无法集中浏览 | 后端新增 `GET /api/media/library` 汇总所有生成图与上传图；侧边栏新增 **`Library`** 入口，提供瀑布流画廊、放大预览、下载、一键跳转原对话 |
| **2** | **Study and learn（苏格拉底学习模式）** | 无此模式 | 输入框 `+` 菜单新增 `Study and learn` 模式开关，开启后注入苏格拉底式循序引导提示词（先问理解、分步讲解、随堂测验） |
| **3** | **Composer `+` 完整模式菜单 + 激活胶囊** | `+` 菜单缺少 `Canvas` / `Study and learn` / `Think longer`，激活后输入框内无可视化可关闭胶囊 | 补齐官方 7 项菜单（添加文件 / 创建图片 / 深度思考 / 深度研究 / 联网搜索 / Canvas / 学习模式），激活模式在输入框底部显示蓝色可关闭胶囊（如 `✕ Study`、`✕ Canvas`） |
| **4** | **Canvas 选区精准改写 & 写作工具条** | Canvas 仅能整篇发给 AI 修改，不支持选中某一段代码/文字定向改写 | 监听 Canvas 文本选区（`selectionStart/End`），选中内容时弹出「仅修改选中段落」提示与快捷按钮（更精简 / 更详细 / 润色语气 / 修复选中代码） |
| **5** | **消息级 `Branch in new chat` + 正文 `[1]` 可点击引用胶囊 + 👍/👎** | 后端 `fork` 已支持 `up_to_message_id`，但单条消息工具栏未暴露；正文 `[1]` 是纯文本不可点 | 每条助手消息底部补齐官方完整工具栏（复制 / 👍 / 👎 / 朗读 / 换模型重生成 / `Branch in new chat`）；正文 `[1][2]` 自动渲染为可点击蓝色来源胶囊（悬停显示域名、点击直达网页） |
| **6** | **全库聊天内容搜索（Search chats）+ 侧边栏日期分组** | `Ctrl+K` 仅按标题前端过滤，搜不到历史消息正文；`Recents` 未按日期分组 | 后端新增 `GET /api/sessions/search?q=...` 全文检索消息正文并高亮片段；侧边栏 `Recents` 按 `Today / Yesterday / Previous 7 Days / Earlier` 分组 |
