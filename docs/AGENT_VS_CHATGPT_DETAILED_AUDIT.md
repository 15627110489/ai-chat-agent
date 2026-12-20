# 当前工程与本机正式版 ChatGPT 桌面端（`ChatGPT.exe` / `OpenAI.Codex 26.1215`）全量界面与功能差异总结

> **纠偏说明与基准来源**：
> 上一版文档参考错了对象（误拿普通浏览器网页版 `chatgpt.com` 当标准，甚至把你截图里原本就正确的桌面端布局说成了“放反了”）。
> 本报告已直接从你电脑上安装的正式版 **`ChatGPT.exe`（`OpenAI.Codex 26.1215.2850.0` 桌面客户端，`webview.asar` + `app.asar` 共 64,533 条真实界面文案与页面定义）** 提取全部真实菜单、面板与设置项，**纯从界面与功能体验视角**，逐块对比正式版客户端与我们当前界面（`http://127.0.0.1:5173/`）的全部差距。

---

## 一、左上角模式切换与左侧边栏（Sidebar）

### 1. 左上角不是死标题，而是 `ChatGPT ⇄ Codex` 双模式切换器
- **正式版 `ChatGPT.exe`**：左上角点击产品名会弹出**模式切换菜单**：
  - **`ChatGPT` 模式**（日常创作、学习与探索）
  - **`Codex` 模式**（构建、调试与交付代码）
- **当前界面**：左上角只是一个写死不可点的 `Codex` 静态文字，没有双模式切换能力。

### 2. 左侧一级导航与自定义侧边栏（`More` 与拖拽排序）
- **正式版 `ChatGPT.exe`**：
  - 默认一级导航包含：`New chat（新聊天）`、**个人常驻智能体（如你截图里的 `Chandler` / `Your dot`）**、`Plugins（五合一扩展中心）`、**`More（更多）`**；
  - 点开 `More` 包含完整二级功能页入口：`Library（资料库）`、`Space（空间）`、`Skills（技能库）`、`Agents（工作区智能体）`、`Scheduled（定时任务收件箱）`、`Code Review（代码审查）`、`Sites（站点）`、`Images`、`GPTs`、`Connections（远程主机连接）`、`Security`；
  - 支持 **`Customize sidebar（自定义侧边栏）`**：可以把任意常用入口固定到一级导航、上下拖拽排序。
- **当前界面**：
  - 没有个人常驻智能体（`Your dot / Chandler`）入口；
  - 没有 `More` 收纳菜单，也没有侧边栏自定义固定与排序；
  - `Plugins` 和 `Automations` 点开只是简陋的小弹窗，不是正式版的独立全屏管理页。

### 3. 侧边栏活动过滤视图（`Activity / Priority`）与未读/审批状态提醒
- **正式版 `ChatGPT.exe`**：
  - 支持开启 **`Activity view / Priority（优先活动区）`**：专门汇总当前**正在后台运行（Working）、有未读新回复（Unread）、正在等待你点审批（Needs approval / Needs input）**的聊天，支持一键 `Mark all as read（全部标为已读）`；
  - 每条聊天右侧还能直接显示关联的 **PR 状态小徽章**（`Open PR`、`Draft PR`、`CI 检查失败/通过`、`代码冲突`、`已合并`）。
- **当前界面**：完全没有未读状态、后台运行状态圆点、待审批提醒徽标、活动筛选视图和 PR 状态徽章。

### 4. 自定义分组（`Custom Sections`）与项目树（`Projects`）
- **正式版 `ChatGPT.exe`**：
  - 除了 `Pinned（置顶）`，还支持新建任意多个 **`Custom Sections（自定义分组）`**，可以把聊天、文档页或项目直接**用鼠标拖进分组**，还能开启 `Automatically organize chats` 自动把新聊天归类到对应分组；
  - **`Projects` 区域**：
    - 支持按主机分组显示（`Local 本机` / `WSL` / `SSH 远程主机` / `Cloud 云端`），并识别标注 **`Git Worktree`（独立工作树副本）**；
    - 支持过滤 `Local projects / ChatGPT projects / Hidden projects` 以及一键折叠全部项目；
    - 鼠标悬停在项目文件夹上会浮出 **项目状态卡片**（显示当前几个任务在跑、几个未读、几个等审批），文件夹右侧菜单可直接：置顶项目、编辑项目、在资源管理器打开、**一键归档该项目下全部旧聊天**、移除项目（不删本地代码文件）；
    - 会话右键/三点菜单支持 **`Move to project`（移入项目，带文件夹权限确认提示）** 和 **`Remove from project`（移出项目）**，删除聊天必弹二次确认框。
- **当前界面**：
  - 没有自定义分组、不支持鼠标拖拽归类、没有远程主机/WSL/Worktree 项目展示；
  - 侧边栏项目文件夹上没有悬停状态卡和 `...` 管理菜单；
  - 聊天移入项目后**没有“移出项目”按钮**；点删除不弹确认框直接秒删；列表最底部两条点 `...` 菜单还会被底边截断挡住。

---

## 二、顶部工具栏与右侧多标签工作台（Side Panel & Outputs）

### 1. 右上角顶栏操作区
- **正式版 `ChatGPT.exe`**：顶栏右侧整齐排列工程与协作动作：
  - **在外部编辑器/终端打开（内置 29 款图标自动识别本机已装软件：VS Code、Cursor、Windsurf、Antigravity、Zed、PyCharm、IntelliJ、WebStorm、GoLand、RustRover、Windows Terminal、Warp、资源管理器等）**；
  - **Git 快捷提交 / 推送 / 创建 PR 入口 & 一键开启 Code Review**；
  - **会话内查找（`Ctrl+F` Find in thread，上一个/下一个命中跳转）**、在新窗口独立打开该聊天、复制会话工作目录路径；
  - **右侧面板开关**与**变更（Changes）面板开关**。
- **当前界面**：外部打开仅写死 3 个简陋选项；没有会话内文字查找条（`Ctrl+F`）；没有顶栏直接发起创建 PR；右上角塞了风格不一的按钮。

### 2. 右侧未展开时的浮动摘要卡（`Outputs` + `Sources`，即你截图右上角那张白卡）
- **正式版 `ChatGPT.exe`**：
  - 支持一键**固定/取消固定（Pin/Unpin Summary Panel）**；
  - 点 `Outputs` 右侧的 **`+`（Create an output）** 不是只能建一个纯文本框，而是弹出**多类型产物创建菜单**，支持直接创建与协作编辑 **6 大类原生产物**：
    1. **`Page / Document`（富文本文档）**：带自动目录大纲（可停靠侧边）、5 档字号预设、支持划选任意段落**添加批注评论（Comments）并一键 `@Assign to ChatGPT` 让 AI 针对该条批注修改**；
    2. **`Spreadsheet / Workbook`（完整电子表格编辑器）**：在右侧直接像 Excel 一样查看编辑多 Sheet 表格、搜索单元格、添加单元格批注；
    3. **`Presentation / Slides`（完整幻灯片编辑器）**：缩略图栏 + 画布元素拖拽/层级调整/右键请求局部修改 + 增删隐藏幻灯片与演示批注；
    4. **`Site / App Preview`（网站与应用实时预览）**：配带内置数据表管理（Database）与站点自动化；
    5. **`Code / Text File Editor`（代码文件编辑器）**：带文件内搜索替换面板、语法高亮与代码符号定义跳转；
    6. **`PDF / DOCX / Jupyter Notebook` 原生阅读与打点批注面板**（支持密码解锁加密 PDF、在 PDF/Word 指定位置打批注让 AI 处理）。
- **当前界面**：
  - 点 `Outputs` 的 `+` 只能打开一个黑白无高亮的裸 `<textarea>` 文本框；
  - **没有电子表格编辑器、没有幻灯片编辑器、没有 PDF/Word 打点批注器、没有富文本 Page 目录与段落评论系统**；
  - 在画布里点 AI 快捷修改按钮（如润色、修 Bug、转语言），**结果根本不会写回右侧面板**，只是往左栏发了一条普通聊天消息。

### 3. 右侧展开后的「多标签页工作台」（`Side Panel Tabs`，可点 `+ New tab` 并排开多个标签）
- **正式版 `ChatGPT.exe`**：右侧展开后像浏览器一样拥有**多标签栏**，可以在同一个会话旁同时打开并切换：
  1. **`Changes`（Git 变更与代码审查标签页）**：不仅能看文件级红绿 Diff，还支持 **代码块级（Hunk）单独暂存 `Stage` / 取消暂存 `Unstage` / 局部回滚 `Revert`**、逐文件勾选 `Mark as viewed（已审阅）`、在代码行上写审查评论；还能切“仅看上一轮 AI 改动（Last Turn）”与“完整 Git 改动”；
  2. **`Files`（文件树与快速搜文件标签页）**：支持实时模糊搜索工作区文件与最近修改文件；
  3. **`Terminal`（真实原生多标签终端）**：基于 Windows ConPTY 原生伪终端，完整支持交互式命令行、`Ctrl+C` 随时中断进程、色彩与快捷键；
  4. **`Browser`（内置完整浏览器标签页！）**：在右侧直接上网或调试本地前端网页——自带地址栏、**手机/平板/4K 响应式屏幕尺寸切换工具栏**、Chrome 扩展栏、一键网页截图发给聊天、以及王牌功能 **`Annotate this page（网页圈选批注模式）`**：直接在网页任意按钮或区块上点一下/框选写一句“把这个按钮改成圆角蓝色”，按发送直接带网页 DOM 上下文交给 Codex 修改前端代码！
  5. **`PR # / MR !`（GitHub / GitLab 合并请求标签页）**：直接在右侧看 PR 描述、CI 流水线报错（点 **`Fix`** 一键让 AI 修挂掉的 CI）、查看和回复同事的 Review 评论、一键 Squash / Merge 合并代码；
  6. **`Subagents`（子智能体监控面板）**、**`Plan / Goals`（任务计划面板）**、以及 **`Side chat`（不打断主线任务、在右侧临时开一个附属小聊天窗问细节）**。
- **当前界面**：
  - 右侧不是多标签工作台，打开画布就会把右栏整个顶掉，无法同时并排切换浏览器、Diff、文件与文档标签；
  - **完全没有内置可圈选批注网页的 `Browser` 标签页**、没有 `PR 详情与一键修 CI` 标签页、没有 `Side chat` 侧边副聊天窗、没有 `Subagents` 独立监控标签；
  - `Diff` 不支持按代码块（Hunk）局部暂存/回滚和标记“已阅”；普通未绑定项目的聊天里右栏甚至完全不显示 `Files` 和 `Diff`；
  - 底部终端不是真伪终端（不能按 `Ctrl+C` 停掉卡住的命令，也不能鼠标拖拽拉高面板）。

---

## 三、底部输入框（`Work with Codex` Composer）与聊天流交互

### 1. 输入框控件与审批交互差异
- **正式版 `ChatGPT.exe`**：
  - 左下角 `+` 菜单支持：上传图片、本地文件、云端网盘文件、以及 **`Attach appshot`（一键抓取当前电脑最前面的应用窗口画面及滚出屏幕外的完整文本）**；
  - 支持直接在输入框切换**运行位置（本机 / 指定文件夹 / 新建 Git Worktree 分支隔离运行 / 云端环境）**；
  - **审批模式与 `Auto-review`（AI 自动安全审核员）**：
    - 四档精细审批策略（`Untrusted` / `On failure 失败时询问` / `On request 按需询问` / `Never 从不询问`），还可开启 **`Auto-review`**（由独立安全审核模型自动放行安全命令、拦截高危操作）；
    - 当弹出审批卡片时，提供 **4 种精准授权按钮**：`Allow once（仅允许这一次）`、`Allow this conversation（本次对话内都允许）`、`Always allow（以后始终允许该命令）`、`Deny（拒绝）`。
  - **强大的 `@` 引用菜单（分 `All / Files / Chats / People` 四个标签）**：敲 `@` 不仅能搜本地文件和文件夹，还能直接 `@其他历史聊天`、`@某个后台子智能体`、`@某个插件 / 技能 / MCP 服务`、`@右侧内置浏览器的某个标签页`！
  - **斜杠命令 `/` 与 `Tab` 预测补全**：敲 `/compact` 会实时显示当前上下文已用百分比（如 `Compact (68% full)`），还有 `/archive`、`/chat`、`/approve`；打字时自动灰字预测下一句你想问的话，按 `Tab` 键直接上屏；
  - **运行中不锁死、支持排队追加指令（Steer / Queue）**：Agent 正在干活时，你可以继续发下一条补充要求排队引导它，**更不会锁死左侧边栏阻止你切去别的聊天并行办公**。
- **当前界面**：
  - 没有 `Appshot` 窗口抓取、没有切换 Worktree 隔离运行、没有 `Auto-review` 智能审核；审批条只有简陋的“拒绝 / Continue”两颗死按钮（没有“本对话内允许 / 永久允许”）；
  - 敲 `@` 和 `/` 没有任何弹出菜单，也没有 `Tab` 预测补全；
  - 右下角虽然画了 `low / medium / high` 推理强度按钮，但切了以后后台根本没传给模型；中文输入法按回车选英文词还会误发送；点画图会冒出两个重复标签；
  - **只要当前有一条消息正在生成，整个左侧边栏被彻底锁死，完全不能切换到其他聊天并行工作**。

### 2. 聊天流中间的过程展示与轮次导航条
- **正式版 `ChatGPT.exe`**：
  - 工具活动会自动聚合成干净易读的统计行（如 `Worked for 2m 26s >` · `Read 4 files, edited 2 files, ran 1 command`），后台派发了多个子智能体时在输入框上方可展开查看每个子智能体正在干什么、用什么模型，并支持一键 `Stop all`；
  - 侧边的轮次刻度导航条不仅不会错位，鼠标移上去能直接预览该轮产出的文件/提交/网页/图片，支持 **`Bookmark turn`（给重要轮次打书签）** 和按对话子话题筛选定位。
- **当前界面**：
  - 部分工具直接显示生硬代码名（`run_python`），Python 画出的图被藏在折叠详情里不直接显示在正文；
  - 刻度条在收起左栏后会悬空错位，且不支持打书签和产物预览；
  - 消息底部的追问建议是写死的固定 3 句假套话；`Continue generating` 超过 500 字就乱弹且把回答劈成两段。

---

## 四、全屏设置中心（Settings —— 差距最大的区域）

正式版 `ChatGPT.exe` 的设置**根本不是一个只有七八项的小弹窗**，而是点击后进入**带左上角 `← Back to app（返回应用）`、顶部 `Search settings（搜索全部设置项）` 以及 `Host 主机筛选器` 的全屏独立设置中心**，按 **6 大分组、共 28 个专业设置页** 组织：

| 分组 | 正式版 `ChatGPT.exe` 真实包含的设置页与核心功能 | 当前工程现状对比 |
| :--- | :--- | :--- |
| **1. App<br>（应用体验）** | • **General（常规）**：界面语言、启动默认打开项（上次停留/新聊天）、回车发送规则（`Enter` 或 `Ctrl+Enter`）、输入预测 `Tab` 补全开关、项目外独立聊天的默认工作文件夹、闲置聊天自动归档、开机自启、空闲自动更新、实验性功能开关<br>• **Appearance（外观）**：浅色/深色/跟随系统、**浅色和深色分别独立配置不同主题**、13 种强调色+自定义取色器、背景色/前景色/文字色/对比度/侧栏毛玻璃半透明度微调、界面字号与文档字号、字体选择、智能标点、**`Streamer Mode（直播防泄密模式：自动打码隐藏界面和对话里的 API Key、密码、邮箱、IP、手机号）`**<br>• **Notifications（通知）**：桌面通知、浏览器通知、Slack 消息联动<br>• **Voice（语音与听写）**：语音音色、全局听写快捷键录制、**个人专有词汇词典（Word lists：手动保存专业术语 + 自动从聊天学习拼写提示）**、本机最近听写录音回放与音频下载<br>• **Keyboard shortcuts（快捷键）**：全站几十项快捷键清单、自定义按键录制、冲突检测与恢复默认<br>• **Appshots（窗口快拍）**：`Alt+Alt` / `Shift+Shift` 快捷键抓拍当前活动窗口、默认发送去向、快门音效<br>• **Browser & Extension（内置浏览器与扩展）**：清理 Cookie/缓存/下载记录、17 项网站权限（摄像头/剪贴板/弹窗等）、一键从 Chrome 导入扩展与登录态<br>• **Computer use & Computer history（电脑操控与活动记忆）**：桌面操控开关、鼠标速度三档、跨应用工作摘要记忆与黑白名单<br>• **Mini & Pets（迷你伴侣浮窗与桌面宠物）**：全局呼出 Mini 小窗热键、桌面陪伴宠物设置<br>• **Accessibility（无障碍与阅读辅助）**：高对比度模式、划词自动解释、**`Reading focus`（阅读聚光灯：跟随鼠标逐句/逐段高亮，防长文串行）**<br>• **Import（一键迁移导入）**：自动扫描并从 Cursor、Claude Code 等其他 AI 工具一键导入项目、Skills、MCP、Hooks 与历史对话 | **严重缺失且含无效假开关**：<br>• 当前只是一个拥挤的弹窗，无设置搜索框，无 `Back to app` 全屏布局；<br>• `Language`、`Spoken language`、`Show additional models` 三个开关点了完全不生效；<br>• 缺少 `Appearance` 独立深度外观页（无字号/字体/对比度调节、无 `Streamer Mode` 密钥隐私打码模式）；<br>• 缺少听写个人专有词典与快捷键自定义录制；<br>• 完全没有 `Appshots`、`Browser`、`Computer use`、`Mini`、`Accessibility 阅读聚光灯`、`Import 一键从其他 AI 工具迁移` 这 7 个页面。 |
| **2. Coding<br>（编程与智能体引擎）** | • **Configuration（智能体配置）**：分层管理全局配置 vs 项目配置、可视化编辑 `config.toml`、四档审批策略、三档沙箱权限（只读 / 工作区读写 / 完全访问）、网络访问开关、四档联网搜索模式（禁用 / 缓存 / 索引 / 实时 Live）、回答详略度（Low/Medium/High）<br>• **Model Providers（模型提供商与网关）**：内置与自定义模型网关管理、Profile 搜索切换、连通性推理测试、状态徽章<br>• **Environments & Codex Cloud（本地与云端环境）**：本地运行环境依赖、云端代码仓运行容器配置<br>• **Worktrees（Git 多工作树管理）**：独立分支工作副本根目录设置、查看与清理各聊天的独立 Worktree<br>• **Git（版本控制偏好）**：AI 自动建分支前缀（如 `codex/`）、Commit 提交说明生成提示词、PR 描述生成提示词、默认建 Draft PR 开关、默认合并方式（Merge / Squash）、`--force-with-lease` 开关、是否启用后台自动 Git Diff<br>• **Code Review & Code Navigation（代码审查与符号导航）**：自动审查与自动安全漏洞审查开关、触发条件、最低报告严重等级（Critical～Low）、全局审查关注点指令；**LSP 语言服务器管理**（安装/管理 Python、TS、Rust、Java 等代码跳转服务）<br>• **Hooks（全生命周期钩子）**：支持全部 **14 类事件**（模型请求前后、工具执行前后、权限申请时、上下文压缩前后、会话启停、用户提交提问时、子智能体启停、回合结束、手动中断），支持 Command / Prompt / Agent / MCP 四类处理器、工具名 Matcher 过滤与超时配置<br>• **Skills（技能管理）**：集中管理个人/项目/推荐技能、在线创建与录制新技能 | **仅做了约 15% 的皮毛**：<br>• `Model Providers` 被单独扔在外部另一个弹窗，没整合进设置中心 `Coding` 分组；<br>• 完全没有 `Git` 规范设置页（分支前缀、Commit/PR 提示词、合并策略）；<br>• 完全没有 `Worktrees`、`Environments`、`Code Review 规则设置` 与 `LSP 代码导航` 页面；<br>• `Hooks` 目前只支持 3 个事件，漏了另外 11 个核心事件，且界面上连过滤工具名的 `Matcher` 输入框都漏了；<br>• 没有全局/项目级 `Configuration` 沙箱与四档搜索策略页。 |
| **3. Integrations<br>（外部集成）** | • **Plugins（五合一插件与市场页）**：分 `Apps / Plugins / Skills / MCPs / Marketplace` 五个标签，支持接入 Git 插件市场或本地文件夹插件源、拖拽上传 `.zip/.tgz` 插件包、对话式创建插件、设置插件默认审批权限<br>• **MCP servers（MCP 服务中心）**：一键 OAuth 连接常用办公套件（Gmail、Google Drive/Calendar、Outlook、Teams、SharePoint、GitHub、Slack）与自定义 MCP Server、一键清理 MCP 应用缓存<br>• **Connections（主机连接）**：管理本机 `Local`、一键配置切换 `WSL` Linux 子系统环境、添加远程 `SSH` 开发机连接 | • 当前插件弹窗只能手写 JSON，没有 `Apps / Plugins / Skills / MCPs / Marketplace` 五合一页面，不支持拖拽装 `.zip` 插件包或添加 Git 插件市场；<br>• `MCP SSE` 连接协议存在残缺；<br>• 完全没有 `Connections`（WSL / 远程 SSH 主机接入）页面。 |
| **4. Profile &<br>5. Account<br>（个性化与用量看板）** | • **Personalization（双轨个性化与 `AGENTS.md`）**：既能设日常 `ChatGPT 自定义指令` 和语气风格、图文可视化回答偏好，又能直接可视化编辑本机的 **`Codex 指令` 与全局 `AGENTS.md` 文件**（若存在 `AGENTS.override.md` 会自动提醒覆盖关系），以及管理 `Codex Memory`（含“是否允许从用了工具/搜索的任务中提炼记忆”开关）<br>• **Usage & billing（多维统计图表看板）**：7 天 / 30 天可视化图表，支持按模型、按推理档位、**按产出代码行数（Lines of code）**、按调用的插件数与技能数查看趋势明细 | • 个性化页无法直接查看和编辑全局 `AGENTS.md`；`Reference chat history` 是无效假开关；下方输入框忘记点 Save 关窗即丢且无未保存提醒；<br>• 用量统计只有 3 个静态总数格子（会话数/回复数/Token 数），没有 7d/30d 趋势图、按模型拆分、代码行数和插件/技能调用统计。 |
| **6. Data & Privacy<br>（数据、归档与磁盘清理）** | • **Data controls（数据控制）**：历史与隐私开关、分享链接管理、全量导出（含完整对话记录）<br>• **Archived chats（独立归档管理页）**：搜索已归档聊天、只读预览内容、单条恢复（Unarchive）或彻底删除<br>• **Device storage（本机磁盘空间分析与旧会话清理器）**：实时测量应用与各文件夹占用的磁盘大小，支持按“超过 N 天未更新”筛选大体积旧聊天（含子智能体日志大小）批量勾选清理释放空间<br>• **Security & Time management**：设备会话安全、免打扰时段（Quiet hours）与专注学习时段计划表 | • 无独立 `Archived chats` 搜索预览恢复页（点 Manage 直接把设置关了）；<br>• 导出数据里漏了所有聊天对话正文；无分享链接管理；<br>• 完全没有 `Device storage` 本机存储空间占用分析与旧会话批量清理工具。 |

---

## 五、全屏独立功能页缺失汇总（侧边栏点开的主视图）

正式版 `ChatGPT.exe` 点击左侧导航时，中间主区域会切换为以下几个**完整的全屏工作视图**，而当前工程要么做成了一个简陋小弹窗，要么完全缺失：

1. **全屏 `Plugins / Extensions` 五合一中心页**（顶部带 `Apps | Plugins | Skills | MCPs | Marketplace` 五标签切换 + 搜索 + 分类卡片 + `Create plugin` / `Create skill` / `Record a skill`）。
2. **全屏 `Automations / Scheduled` 任务中心页**（支持 `Interval 间隔 / Daily 每天几点 / Weekdays 工作日 / Weekly 每周几 / Monthly 每月 / Custom` 完整日程表、指定运行模型与推理强度、选择“每次跑在新聊天 vs 追加到同一聊天”、成功后自动归档开关、以及编辑已有任务；当前只能选 4 个死分钟数且建完不能编辑）。
3. **全屏 `Library / Space` 多类型资产库页**（不仅管图片，还统一管理你创建的所有 `Pages 文档`、`Spreadsheets 表格`、`Presentations 幻灯片`、`PDFs`、`Sites 站点`、`Folders 文件夹` 与 `30 天回收站 Trash`，支持按“上传的 / AI 生成的”及文件类型多维筛选、收藏夹、重命名、移动文件夹、删除与一键“基于此文件发起聊天”；当前只能看图片且连删除按钮都没有）。
4. **全屏 `Agents`（多智能体编排页）与 `Code Review`（代码仓 PR 自动审查中心页）**（当前完全缺失）。
