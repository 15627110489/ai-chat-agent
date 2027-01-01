# ChatGPT 桌面端视觉规范死锁文件（`chatgpt-tokens.md`）

> **文件状态**：核心死锁区（Core Locked Zone）
> **适用范围**：`apps/web/src/**`、`apps/desktop/src/**`、`packages/contracts/src/core/**`
> **对齐基线**：2026 年底统一版 ChatGPT 桌面客户端（Electron，融合 ChatGPT + Codex 双模式与 Quick Chat 悬浮窗）
> **变更门槛**：修改本文件必须提交 RFC 并在 Commit Trailer 中声明 `Touch-Core: true`，经 L2 人工审核通过后方可合入。

---

## 1. 设计原则与工程死锁红线

本文件是 `ai-chat-agent` 桌面客户端 UI 切片的唯一视觉真源（Single Source of Truth）。所有由 Codex CLI 或开发者实现的 UI 切片必须严格遵守以下硬性约束：

1. **禁止硬编码色值与魔法像素**：业务切片（`apps/web/src/features/**`、`apps/desktop/src/**`）中严禁出现十六进制色值（如 `#212121`、`bg-[#2f2f2f]`）、裸 `rgb()/rgba()` 或非规范任意间距（如 `p-[13px]`）。所有颜色、字号、圆角、阴影与层级必须通过语义 CSS 变量或 Tailwind Token 引用。
2. **暗/亮双主题一等公民**：任何新增组件必须同时在 Light 与 Dark 模式下通过视觉验证，不得依赖 `dark:` 临时补丁覆盖硬编码颜色，优先使用自动响应 `[data-theme="dark"]` 的语义变量。
3. **单文件与切片隔离**：严格服从 `AGENTS.md` 工程门禁——单文件代码行数 `≤ 300` 行，零 `any` / `@ts-ignore` / `eslint-disable`，禁止跨 `features/` 切片直接导入组件或状态。
4. **对比度底线（WCAG AA）**：正文及交互文字对比度必须 `≥ 4.5:1`，大字号标题（`≥ 18px` bold 或 `≥ 24px`）及图标/边框控件对比度必须 `≥ 3.0:1`。

---

## 2. 暗/亮双色板与语义 Token

所有色板变量定义于 `apps/web/src/core/styles/tokens.css` 并在应用入口加载。主题切换通过在 `<html>` 上切换 `data-theme="light"` 与 `data-theme="dark"` 实现（支持跟随系统 `prefers-color-scheme`）。

### 2.1 语义颜色对照表

| 分类 | CSS 变量名 | Light 模式 | Dark 模式 | 用途说明 |
| :--- | :--- | :--- | :--- | :--- |
| 背景 | `--bg-canvas` | `#FFFFFF` | `#212121` | 主对话区画布底色 |
| 背景 | `--bg-sidebar` | `#F9F9F9` | `#171717` | 左侧边栏与窗口顶栏底色 |
| 背景 | `--bg-surface` | `#F4F4F4` | `#2F2F2F` | 输入框（Composer）、工具卡片、次级容器 |
| 背景 | `--bg-surface-hover` | `#ECECEC` | `#3A3A3A` | 侧边栏项、菜单项、按钮悬停态 |
| 背景 | `--bg-surface-active` | `#E3E3E3` | `#424242` | 当前选中会话、模式切换激活胶囊 |
| 背景 | `--bg-elevated` | `#FFFFFF` | `#2A2A2A` | 弹窗、Popover、`/` 工具菜单、下拉面板 |
| 背景 | `--bg-user-bubble` | `#F4F4F4` | `#2F2F2F` | 用户消息气泡底色 |
| 背景 | `--bg-code-block` | `#F7F7F8` | `#0D0D0D` | Markdown 代码块内容区底色 |
| 背景 | `--bg-code-header` | `#ECECF1` | `#262626` | 代码块顶部语言标签与复制操作条 |
| 背景 | `--bg-overlay` | `rgba(0, 0, 0, 0.35)` | `rgba(0, 0, 0, 0.60)` | 模态框遮罩层 |
| 背景 | `--bg-temp-chat` | `#F2F4F7` | `#1B1E24` | 临时对话（Temporary Chat）状态条与画布微调 |
| 文本 | `--text-primary` | `#0D0D0D` | `#ECECEC` | 正文、标题、主按钮标签（对比度 > 13:1） |
| 文本 | `--text-secondary` | `#5D5D5D` | `#B4B4B4` | 侧边栏分组、辅助说明、工具摘要（对比度 ≥ 6.4:1） |
| 文本 | `--text-tertiary` | `#6E6E6E` | `#8E8E8E` | 时间戳、占位符、禁用文案（满足 ≥ 4.5:1） |
| 文本 | `--text-inverse` | `#FFFFFF` | `#0D0D0D` | 主操作实心按钮（发送/停止）内图标与文字 |
| 文本 | `--text-link` | `#0969DA` | `#6CB6FF` | Markdown 链接与可点击引用 |
| 边框 | `--border-subtle` | `rgba(0, 0, 0, 0.06)` | `rgba(255, 255, 255, 0.08)` | 侧边栏分割线、标题栏底边、表格内部细线 |
| 边框 | `--border-default` | `rgba(0, 0, 0, 0.12)` | `rgba(255, 255, 255, 0.14)` | 卡片描边、输入框边框、下拉菜单外框 |
| 边框 | `--border-strong` | `rgba(0, 0, 0, 0.22)` | `rgba(255, 255, 255, 0.26)` | 悬浮态强调边框、滑块轨道激活态 |
| 边框 | `--border-focus` | `#0D0D0D` | `#ECECEC` | 键盘焦点环（`:focus-visible`） |
| 强调 | `--accent-primary` | `#0D0D0D` | `#FFFFFF` | ChatGPT 主操作实心按钮（发送、确认） |
| 强调 | `--accent-primary-hover` | `#2B2B2B` | `#D9D9D9` | 主操作实心按钮悬停态 |
| 强调 | `--accent-codex` | `#0F766E` | `#2DD4BF` | Codex 模式徽标、Worktree 运行态指示点 |
| 强调 | `--accent-codex-subtle` | `rgba(15, 118, 110, 0.10)` | `rgba(45, 212, 191, 0.14)` | Codex 标签底色与激活态淡底 |
| 强调 | `--accent-temp-chat` | `#475467` | `#98A2B3` | 临时对话图标与虚线边框强调色 |
| 状态 | `--status-success` | `#15803D` | `#4ADE80` | 执行成功、测试通过、已合并状态 |
| 状态 | `--status-warning` | `#B45309` | `#FBBF24` | 需人工确认、配额预警、待审 Diff |
| 状态 | `--status-danger` | `#DC2626` | `#F87171` | 删除操作、错误卡片、失败校验 |
| 状态 | `--status-info` | `#0284C7` | `#38BDF8` | 工具运行中、信息提示条 |
| Diff | `--diff-add-bg` | `rgba(21, 128, 61, 0.12)` | `rgba(74, 222, 128, 0.14)` | Codex Split Diff 新增行背景 |
| Diff | `--diff-add-text` | `#166534` | `#86EFAC` | Codex Split Diff 新增行文字/符号 |
| Diff | `--diff-del-bg` | `rgba(220, 38, 38, 0.12)` | `rgba(248, 113, 113, 0.14)` | Codex Split Diff 删除行背景 |
| Diff | `--diff-del-text` | `#991B1B` | `#FCA5A5` | Codex Split Diff 删除行文字/符号 |

### 2.2 标准 CSS 变量模板（`tokens.css`）

```css
:root,
[data-theme="light"] {
  color-scheme: light;
  --bg-canvas: #ffffff;
  --bg-sidebar: #f9f9f9;
  --bg-surface: #f4f4f4;
  --bg-surface-hover: #ececec;
  --bg-surface-active: #e3e3e3;
  --bg-elevated: #ffffff;
  --bg-user-bubble: #f4f4f4;
  --bg-code-block: #f7f7f8;
  --bg-code-header: #ececf1;
  --bg-overlay: rgba(0, 0, 0, 0.35);
  --bg-temp-chat: #f2f4f7;

  --text-primary: #0d0d0d;
  --text-secondary: #5d5d5d;
  --text-tertiary: #6e6e6e;
  --text-inverse: #ffffff;
  --text-link: #0969da;

  --border-subtle: rgba(0, 0, 0, 0.06);
  --border-default: rgba(0, 0, 0, 0.12);
  --border-strong: rgba(0, 0, 0, 0.22);
  --border-focus: #0d0d0d;

  --accent-primary: #0d0d0d;
  --accent-primary-hover: #2b2b2b;
  --accent-codex: #0f766e;
  --accent-codex-subtle: rgba(15, 118, 110, 0.1);
  --accent-temp-chat: #475467;

  --status-success: #15803d;
  --status-warning: #b45309;
  --status-danger: #dc2626;
  --status-info: #0284c7;

  --diff-add-bg: rgba(21, 128, 61, 0.12);
  --diff-add-text: #166534;
  --diff-del-bg: rgba(220, 38, 38, 0.12);
  --diff-del-text: #991b1b;

  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.05);
  --shadow-md: 0 4px 16px rgba(0, 0, 0, 0.08), 0 0 0 1px var(--border-subtle);
  --shadow-lg: 0 12px 32px rgba(0, 0, 0, 0.14), 0 0 0 1px var(--border-default);
}

[data-theme="dark"] {
  color-scheme: dark;
  --bg-canvas: #212121;
  --bg-sidebar: #171717;
  --bg-surface: #2f2f2f;
  --bg-surface-hover: #3a3a3a;
  --bg-surface-active: #424242;
  --bg-elevated: #2a2a2a;
  --bg-user-bubble: #2f2f2f;
  --bg-code-block: #0d0d0d;
  --bg-code-header: #262626;
  --bg-overlay: rgba(0, 0, 0, 0.6);
  --bg-temp-chat: #1b1e24;

  --text-primary: #ececec;
  --text-secondary: #b4b4b4;
  --text-tertiary: #8e8e8e;
  --text-inverse: #0d0d0d;
  --text-link: #6cb6ff;

  --border-subtle: rgba(255, 255, 255, 0.08);
  --border-default: rgba(255, 255, 255, 0.14);
  --border-strong: rgba(255, 255, 255, 0.26);
  --border-focus: #ececec;

  --accent-primary: #ffffff;
  --accent-primary-hover: #d9d9d9;
  --accent-codex: #2dd4bf;
  --accent-codex-subtle: rgba(45, 212, 191, 0.14);
  --accent-temp-chat: #98a2b3;

  --status-success: #4ade80;
  --status-warning: #fbbf24;
  --status-danger: #f87171;
  --status-info: #38bdf8;

  --diff-add-bg: rgba(74, 222, 128, 0.14);
  --diff-add-text: #86efac;
  --diff-del-bg: rgba(248, 113, 113, 0.14);
  --diff-del-text: #fca5a5;

  --shadow-sm: 0 1px 2px rgba(0, 0, 0, 0.3);
  --shadow-md: 0 6px 20px rgba(0, 0, 0, 0.4), 0 0 0 1px var(--border-subtle);
  --shadow-lg: 0 16px 40px rgba(0, 0, 0, 0.55), 0 0 0 1px var(--border-default);
}
```

---

## 3. 排版系统（Typography）

### 3.1 字体栈（Latin + CJK 混排）

| Token | 字体定义 | 适用场景 |
| :--- | :--- | :--- |
| `--font-sans` | `-apple-system, BlinkMacSystemFont, "SF Pro Text", "Segoe UI", "PingFang SC", "Hiragino Sans GB", "Microsoft YaHei", "Noto Sans CJK SC", sans-serif` | 全局 UI、对话正文、侧边栏、标题 |
| `--font-mono` | `"SF Mono", ui-monospace, "Cascadia Code", "JetBrains Mono", Menlo, Monaco, Consolas, monospace` | 代码块、行内代码、Diff 行号、工具 JSON 负载、命令提示 |

### 3.2 字阶规范（Type Scale）

| 角色 | 字号 | 行高 | 字重 | 字距 | 适用场景 |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `display-empty` | `28px` | `36px` | `600` | `-0.02em` | 新对话空状态居中问候语 |
| `heading-1` | `22px` | `30px` | `600` | `-0.015em` | 模态框标题、Markdown `H1` |
| `heading-2` | `18px` | `26px` | `600` | `-0.01em` | 设置分区标题、Markdown `H2` |
| `heading-3` | `15px` | `22px` | `600` | `0` | Markdown `H3`、右栏面板标题 |
| `body-chat` | `15px` | `24px` (`1.6`) | `400` | `0` | 对话消息正文（中英混排最佳阅读密度） |
| `ui-base` | `14px` | `20px` | `400` / `500` | `0` | 侧边栏会话项、按钮标签、菜单项、输入框正文 |
| `ui-sm` | `13px` | `18px` | `400` / `500` | `0` | 推理折叠卡标题、工具调用摘要、模型选择器 |
| `meta-xs` | `12px` | `16px` | `500` | `0.01em` | 侧边栏分组标题、时间戳、分支计数 `< 1/2 >`、快捷键提示 |
| `code-block` | `13px` | `20px` | `400` | `0` | 代码块、Split Diff、终端输出 |
| `code-inline` | `13.5px` | `inherit` | `400` | `0` | 行内代码（搭配 `padding: 2px 6px` 与 `--bg-surface`） |

### 3.3 排版细节死锁规则

- **等宽数字（`tabular-nums`）**：所有动态计数、时间戳、推理耗时（`Thought for 4.2s`）、分支切换器（`< 1/2 >`）、Diff 行号、Token 统计必须启用 `font-variant-numeric: tabular-nums`，杜绝流式更新时水平抖动。
- **Markdown 正文节奏**：段落间距 `12px`；无序/有序列表左缩进 `20px`，列表项间距 `6px`；引用块左边框 `3px solid var(--border-strong)`，左内边距 `12px`；表格单元格内边距 `8px 12px`，表头使用 `--bg-surface` 且不加粗过重（`500`）。

---

## 4. 间距、圆角、阴影与层级

### 4.1 间距网格（4px 基准）

所有外边距、内边距与组件间隙必须落在 4px 栅格内：`4px`（`1`）、`8px`（`2`）、`12px`（`3`）、`16px`（`4`）、`20px`（`5`）、`24px`（`6`）、`32px`（`8`）、`48px`（`12`）。仅在极少数图标微调或 `1px` 细线边框时允许 `2px` / `6px` / `10px`。

### 4.2 圆角规范（Border Radius）

| Token | 数值 | 适用组件 |
| :--- | :--- | :--- |
| `--radius-xs` | `6px` | 行内代码、快捷键徽章、小尺寸图标按钮 |
| `--radius-sm` | `8px` | 侧边栏会话项、下拉菜单项、模式切换内胶囊 |
| `--radius-md` | `12px` | 推理/工具折叠卡、代码块容器、标准卡片、输入框附件缩略图 |
| `--radius-lg` | `16px` | 模态框、`/` 工具菜单 Popover、Quick Chat 悬浮窗 |
| `--radius-xl` | `20px` | 用户消息气泡 |
| `--radius-composer` | `24px` | 底部主输入框（Composer）外框 |
| `--radius-pill` | `9999px` | 发送/停止圆形按钮、模型胶囊、推理强度滑块圆点、滚动回底按钮 |

### 4.3 Z-Index 层级阶梯

| Token | 值 | 适用层 |
| :--- | :--- | :--- |
| `--z-base` | `0` | 主画布与消息流 |
| `--z-sticky` | `10` | 顶栏、代码块吸顶头、消息日期分隔条 |
| `--z-composer` | `20` | 底部悬浮输入框与“回到底部”按钮 |
| `--z-sidebar` | `30` | 侧边栏抽屉（窄窗覆层模式） |
| `--z-popover` | `40` | 模型选择器、推理滑块面板、`/` 斜杠菜单、右键菜单 |
| `--z-modal` | `50` | 设置弹窗、全局搜索（`Cmd/Ctrl+K`）、删除确认框 |
| `--z-toast` | `60` | 全局通知提示条 |
| `--z-quick-chat` | `70` | Quick Chat 独立悬浮窗内部最高浮层 |

---

## 5. Electron 桌面端窗口与三栏布局尺寸

### 5.1 主窗口几何约束（`apps/desktop`）

| 参数 | 规范值 | 说明 |
| :--- | :--- | :--- |
| 默认尺寸 | `1280 × 820` | 首次启动默认居中窗口尺寸 |
| 最小尺寸 | `960 × 640` | 防止三栏与输入框挤压变形 |
| 顶部标题栏高度 | `44px` | 隐藏系统原生标题栏（`titleBarStyle: 'hiddenInset'` / `titleBarOverlay`） |
| macOS 交通灯避让 | `padding-left: 78px` | 侧边栏收起时主栏左上角按钮必须避让交通灯 |
| Windows 窗口控制避让 | `padding-right: 138px` | 顶栏右侧操作区必须为最小化/最大化/关闭按钮预留空间 |
| 拖拽区规则 | `-webkit-app-region: drag` | 仅空白标题栏可拖拽；所有按钮、输入框、下拉触发器必须显式声明 `no-drag` |

### 5.2 三栏响应式布局

| 区域 | 桌面宽度规范 | 行为与约束 |
| :--- | :--- | :--- |
| 左侧边栏（Sidebar） | 默认 `260px`（展开）；`0px`（完全收起） | 收起后在顶栏左上角保留展开按钮与新建对话按钮；窗口宽度 `< 1040px` 且右栏打开时自动收起侧边栏 |
| 主对话区（Main Column） | 自适应剩余空间，内层消息流与输入框 `max-width: 768px`（`48rem`），水平内边距 `24px` | 消息流居中排布；用户与助手消息垂直间距 `24px`，同轮工具卡与正文间距 `12px` |
| 右侧协作栏（Right Rail） | 默认 `480px` 或 `45%` 视口宽，最小 `360px` | 用于 Canvas 预览、Codex Split Diff、嵌入式浏览器视图；分割线视觉宽 `1px`（`--border-subtle`），拖拽热区 `6px` |

### 5.3 Quick Chat 悬浮伴随窗（`Option+Space` / `Alt+Space`）

- **窗口属性**：无边框（`frame: false`）、置顶（`alwaysOnTop: true`）、圆角 `16px`（`--radius-lg`）、带 `--shadow-lg` 阴影与轻微毛玻璃背景（支持系统 Vibrancy 时优先使用）。
- **尺寸**：固定宽 `640px`；初始单行输入态高 `72px`；流式回复展开时自适应增长，最大高度 `480px`（超出内部滚动）。
- **交互闭环**：支持 `Esc` 立即隐藏窗口，`Cmd/Ctrl+Enter` 提升并跳转到主窗口继续完整对话，并支持一键截取当前活跃应用窗口（Appshots）作为上下文附件。

---

## 6. 侧边栏结构规范（统一 ChatGPT + Codex）

侧边栏总宽 `260px`，背景 `--bg-sidebar`，右侧 `1px solid var(--border-subtle)`，内边距 `8px`。

### 6.1 顶部固定区（Top Header）

1. **窗口控制与快捷行（`height: 36px`）**：左侧收起侧边栏图标按钮，右侧搜索按钮（`Cmd/Ctrl+K`）与新建对话按钮（`Cmd/Ctrl+N`）。
2. **模式切换器（Mode Switcher）**：全宽分段胶囊（`height: 32px`，底色 `--bg-surface`，内边距 `2px`，圆角 `--radius-sm`），包含 `ChatGPT` 与 `Codex` 两个等宽标签：
   - 激活态背景 `--bg-elevated`（Light）或 `--bg-surface-active`（Dark），带 `--shadow-sm`。
   - 切换至 `Codex` 时，模式图标与运行态徽标使用 `--accent-codex`。

### 6.2 导航与列表区（可滚动，自定义 6px 细滚动条）

所有列表项高度统一为 `34px`，水平内边距 `10px`，图标尺寸 `16px`，图标与文字间距 `10px`，圆角 `--radius-sm`：

1. **ChatGPT 模式分区顺序**：
   - **快捷入口**：`New chat`、`Search`、`Projects`、`Library / Space`、`Scheduled`、`Plugins / MCP`（折叠或精简展示，单屏不超过 5 项高频入口）。
   - **`Pinned`（置顶）**：用户手动置顶的对话，右侧悬浮显示图钉/更多菜单按钮。
   - **`Projects`（项目）**：可折叠目录，项目图标区分隔离上下文；展开显示项目内会话与“新建项目会话”入口。
   - **`Recent`（最近对话）**：按 `Today`、`Yesterday`、`Previous 7 Days`、`Previous 30 Days` 分组；分组标题使用 `meta-xs`（`12px`，`--text-tertiary`），上外边距 `16px`。
   - **单行截断与操作**：标题超长采用右侧渐变淡出（`mask-image`），悬停时平滑浮现 `...` 菜单按钮（Rename / Pin / Move to Project / Delete）。
2. **Codex 模式分区顺序**：
   - **`Active Tasks`（运行中任务）**：显示任务标题与状态圆点（运行中 `--status-info` 脉冲、待审 Diff `--status-warning`、已完成 `--status-success`）。
   - **`Worktrees / Repositories`（仓库与工作树）**：按本地 Git 仓库分组，副标题显示分支名（`code-block` `12px`，`--text-tertiary`）。

### 6.3 底部固定区（Sticky Footer）

高度 `52px`，顶部 `1px solid var(--border-subtle)`，水平内边距 `10px`。左侧显示用户头像（`28px` 圆形）与名称/引擎连接状态（如 `Codex SDK · Ready`），右侧放置设置图标按钮（触发 Settings 模态框）。

---

## 7. 核心组件与微交互标准

### 7.1 底部输入框（Composer）

- **容器**：宽 `100%`（受父容器 `max-width: 768px` 约束），背景 `--bg-surface`，边框 `1px solid var(--border-default)`，圆角 `--radius-composer`（`24px`），内边距 `12px 14px 10px`。聚焦时边框平滑过渡至 `--border-strong`。
- **文本域**：最小高度 `44px`，随内容自动撑高至 `max-height: 200px` 后开启内部滚动；`Enter` 发送，`Shift+Enter` 换行；中文输入法组合态（`isComposing === true`）下严禁误触发送。
- **底部控制条（`height: 32px`，左右两端对齐）**：
  - **左侧**：`+` 附件按钮（本地文件 / 文件夹 / Appshots 截窗）、`/` 工具触发器、**模型与推理强度选择器**、**Temporary Chat 开关**（开启后按钮高亮 `--accent-temp-chat`，顶部显示虚线边框提示条“临时对话不会保存历史与记忆”）。
  - **右侧**：语音/状态提示（预留）与主动作圆钮（`32px × 32px`，`--radius-pill`；空闲不可发送态 `opacity: 0.35`，可发送态 `--accent-primary` + 上箭头图标，流式生成态切换为实心方块 Stop 图标）。

### 7.2 推理强度滑块（Reasoning Effort Slider）与 `/` 斜杠工具菜单

- **推理强度滑块**：嵌入模型选择器弹出层底部或快捷控制条，采用 **5 档离散刻度**：`Instant` / `Medium` / `High` / `Extra High` / `Pro`。
  - 轨道高 `4px`（`--border-default`），激活段 `--accent-primary`，滑块手柄 `14px` 圆形（悬停放大至 `16px`）。
  - 必须支持键盘左右方向键调节与 `aria-valuetext` 播报，并在滑块上方实时显示当前档位标签与耗时/深度简述。
- **`/` 斜杠工具菜单**：输入首字符 `/` 或点击工具图标弹出，锚定于输入框正上方 `8px`，宽度 `280px`，圆角 `--radius-lg`，背景 `--bg-elevated`，阴影 `--shadow-md`。
  - 内置标准指令：`/Search`、`/DeepResearch`、`/Image`、`/Plan`（及已注册的 MCP 工具）。
  - 支持 `ArrowUp` / `ArrowDown` 高亮、`Enter` / `Tab` 选中插入为输入框内联胶囊标签、`Esc` 关闭。

### 7.3 消息流、流式滚动与分支切换

- **用户消息**：右对齐，最大宽度 `70%`，背景 `--bg-user-bubble`，圆角 `--radius-xl`（`20px`），内边距 `10px 16px`。悬停时在气泡下方显示低饱和操作条（Copy、Edit，淡入 `120ms`）。
- **助手消息**：左对齐占满 `768px` 栏宽，无气泡底色。流式输出末尾显示 `6px` 柔和圆点光标（脉冲 `1000ms`）；生成完成后在消息底部显示操作条：Copy、Regenerate、**分支切换器 `< 1/2 >`**（启用 `tabular-nums`，按钮热区 `24px × 24px`）、模型与耗时徽标。
- **流式自动滚动与手动打断（Scroll Lock-Break）**：
  - 当用户位于底部阈值 `≤ 48px` 内时，流式增量自动保持吸底。
  - 一旦检测到用户向上滚动（`wheel` / `touchmove` / 拖动滚动条脱离底部 `> 48px`），**立即中止自动吸底**，绝不与用户抢夺滚动条，并在输入框上方 `16px` 居中浮现 `32px` 圆形“回到底部”按钮（`--bg-elevated` + `--shadow-md`）。

### 7.4 可折叠推理卡与工具调用卡

- **推理折叠卡（Reasoning Card）**：默认折叠态高 `36px`，背景透明或 `--bg-surface` 轻量胶囊，左侧显示旋转加载器（思考中）或折叠箭头（已完成），主文案显示 `Thinking...` 或 `Thought for 4.2s`（`tabular-nums`）。点击展开采用 CSS Grid `grid-template-rows: 0fr -> 1fr`（`200ms`），内部思考流使用 `13px` `--text-secondary` 与左竖线引导。
- **工具 / MCP / 浏览器执行卡（Tool Card）**：圆角 `--radius-md`（`12px`），边框 `1px solid var(--border-subtle)`，背景 `--bg-surface`。单行头部展示工具名称、目标摘要（如域名/文件路径）与状态图标；展开后以 `--font-mono` 显示结构化参数与结果；涉及本地写操作或命令执行时，在卡片底部提供明确的主/次确认按钮。

### 7.5 动效曲线与无障碍标准

| 交互类型 | 时长 | 缓动函数（Easing） |
| :--- | :--- | :--- |
| 悬停色变、图标显隐 | `120ms` | `cubic-bezier(0.4, 0, 0.2, 1)` |
| Popover、`/` 菜单、模态框入场 | `180ms` | `cubic-bezier(0.16, 1, 0.3, 1)` |
| 侧边栏折叠、推理/工具卡展开 | `200ms` | `cubic-bezier(0.16, 1, 0.3, 1)` |
| 流式光标 / 运行态脉冲 | `1000ms` | `ease-in-out infinite` |

- **焦点可见性**：禁止全局 `outline: none`；所有可交互元素必须使用 `:focus-visible { outline: 2px solid var(--border-focus); outline-offset: 2px; }`。
- **减弱动态偏好**：必须在 `tokens.css` 全局声明以下规则：

```css
@media (prefers-reduced-motion: reduce) {
  *,
  *::before,
  *::after {
    animation-duration: 0.01ms !important;
    animation-iteration-count: 1 !important;
    transition-duration: 0.01ms !important;
    scroll-behavior: auto !important;
  }
}
```

---

## 8. Codex CLI 切片验收与自动化自检协议（链路 C）

每当 Codex CLI 开发或修改任何 UI 切片时，必须同时满足 L1 静态门禁与 L2 视觉回放门禁，方可宣告任务完成。

### 8.1 强制 `data-testid` 契约

以下关键 DOM 节点必须严格保留指定 `data-testid`，供 Playwright 回归与截图脚本定位：

| 组件 / 控件 | 强制 `data-testid` |
| :--- | :--- |
| 侧边栏容器 | `sidebar-root` |
| 模式切换（ChatGPT / Codex） | `sidebar-mode-chatgpt` / `sidebar-mode-codex` |
| 侧边栏折叠/展开按钮 | `sidebar-toggle-btn` |
| 新建对话按钮 | `new-chat-btn` |
| 输入框文本域 | `composer-input` |
| 发送 / 停止按钮 | `composer-send-btn` / `composer-stop-btn` |
| 推理强度滑块 | `reasoning-slider` |
| `/` 斜杠工具菜单 | `slash-menu` |
| Temporary Chat 开关 | `temp-chat-toggle` |
| 用户消息 / 助手消息容器 | `message-item-user` / `message-item-assistant` |
| 分支切换器 | `branch-switcher` |
| 推理折叠卡 / 工具调用卡 | `reasoning-card` / `tool-card` |
| 回到底部悬浮按钮 | `scroll-to-bottom-btn` |
| 右侧协作栏（Canvas / Diff / Browser） | `right-rail` |
| Quick Chat 悬浮窗根容器 | `quick-chat-window` |

### 8.2 确定性回放与 Playwright 视觉门禁

1. **L1 静态校验**：执行 `pnpm verify`（`ESLint` + `tsc --noEmit` + 全量 `Vitest`），确保无硬编码色值违规、无类型错误且单文件 `≤ 300` 行。
2. **L2 确定性回放**：以 `MOCK_ENGINE=1` 启动本地环境，依次触发内置确定性剧本：
   - `/mock-reasoning`：验证推理折叠卡展开/收起、耗时 `tabular-nums` 与流式自动滚动打断。
   - `/mock-tools`：验证工具/MCP 执行卡、状态点与确认按钮样式。
   - `/mock-canvas`：验证右栏（Split Diff / Canvas）开启、拖拽分割线与窄窗自动收起侧边栏。
   - `/mock-error`：验证 `--status-danger` 错误卡片与重试按钮。
3. **无头截图与零报错断言**：Playwright 必须在 `1280×820`（标准桌面）与 `960×640`（最小窗口）下分别截取 `light` 与 `dark` 主题画面，并强制断言：
   - `console.error === 0` 且 `pageerror === 0`；
   - 全局 `document.documentElement.scrollWidth <= window.innerWidth`（零横向溢出）；
   - 所有新增交互元素在键盘 `Tab` 聚焦下可见焦点环。
