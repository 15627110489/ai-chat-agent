# Antigravity 全功能自主开发执行手册（`S11–S17` 完整交付包）

本压缩包直接对齐 **`ai-chat-agent`（分支 `009-ts-monorepo-core`，已完成 `S01–S10` 基线）** 的真实目录结构。解压覆盖到仓库根目录后，即可直接把任务交给 **Antigravity** 按 `S11 → S17` 顺序把最新版 Codex + ChatGPT 桌面端的全部功能与浅色视觉逐一做完并跑通自动化门禁。

## 1. 解压后的文件清单与作用

| 仓库相对路径 | 作用说明 |
| :--- | :--- |
| `ANTIGRAVITY_MASTER_PLAYBOOK.md` | 本执行手册与复制即用的 Antigravity 驱动提示词 |
| `.agents/skills/codex-slice-runner/SKILL.md` | Antigravity 专属执行技能（自动约束零假控件、`≤300` 行、`tokens.css` 与 `pnpm harness:check`） |
| `docs/architecture/03-product-ui-design.md` | **V2.0 最新版客户端全界面拓扑与渐进式前端开发总规范**（覆盖录屏全部 7 大界面域） |
| `docs/design/chatgpt-tokens.md` | V2.0 Light-First 语义 Token 规范（死锁区真源，配合 `RFC-003` 更新） |
| `docs/design/tokens.v2.ready.css` | 可直接在 `S11` 中复制到 `apps/web/src/core/styles/tokens.css` 的完整双主题 CSS 变量文件 |
| `docs/design/ui-reference-prototype.html` | 零假控件、1:1 最新浅色视觉的本地可交互 HTML 参照原型 |
| `docs/roadmap/slices.md` | 更新后的 `S01–S17` 全景切片路线图 |
| `docs/rfcs/RFC-003-to-006-approved.md` | `S11–S16` 涉及核心死锁区的最小契约升级预批说明（`RFC-003` 至 `RFC-006`） |
| `specs/S11-light-desktop-reskin.md` | **S11**：纯前端最新浅色视觉换肤（100% 绑定已有真实功能，零假按钮） |
| `specs/S12-fullpage-settings-and-models.md` | **S12**：全窗口双栏设置页、右下 5 节点滑块+模型组合浮层、跨模型切换分割线 |
| `specs/S13-desktop-chrome-and-capture.md` | **S13**：Electron 无边框顶栏菜单（`文件/编辑/视图/帮助` + `< >`）与一键截屏直传附件 |
| `specs/S14-plus-skills-slash-mentions.md` | **S14**：`+` 附件与技能浮层、`/` 全指令面板与 `@` 工作区文件/会话引用 |
| `specs/S15-project-empty-and-sandbox-tiers.md` | **S15**：项目专属空状态（立方体图标 + 上下文胶囊）与第 3 档 `完全访问` 沙盒闭环 |
| `specs/S16-split-workspace-panels.md` | **S16**：右侧 `2×2` `新建` 面板启动器与多标签分屏工作台（编辑器/文件/终端/受控浏览器） |
| `specs/S17-plugins-hub-and-share.md` | **S17**：全窗口 `插件` 目录中心、侧栏 `更多 ▸` 子菜单与会话快照 `分享` 预览弹窗 |

## 2. 安装步骤（10 秒就绪）

将本压缩包直接解压到你的 `ai-chat-agent` 仓库根目录（确保当前在 `009-ts-monorepo-core` 或基于它切出的新开发分支，且工作区干净）：

```powershell
# PowerShell 示例：在仓库根目录检查文件已就位
git status
```

> **提示**：解压后请先把新增的文档与 `specs/S11..S17` 做一次 `chore(roadmap): add V2 UI design spec and S11-S17 slice specs` 提交（因为 `docs/design/chatgpt-tokens.md` 在核心死锁区中，提交文档时如包含它，可在运行 `harness:check` 时加 `--allow-core RFC-003`，或者留到 `S11` 一起随 `tokens.css` 提交）。

## 3. 发给 Antigravity 的复制即用提示词

### 方式 A：最稳妥的逐切片推进指令（强烈推荐，先看 S11 纯净换肤效果）

把下面这段话直接发给 Antigravity：

```text
请先阅读 AGENTS.md、.agents/skills/codex-slice-runner/SKILL.md、docs/architecture/03-product-ui-design.md 和 specs/S11-light-desktop-reskin.md。
现在只执行 S11（light-desktop-reskin）：
1. 用 docs/design/tokens.v2.ready.css 更新 apps/web/src/core/styles/tokens.css（已获批 RFC-003），将默认主题切为 light 并同步更新 theme.test.ts 与 chat-stream.test.ts；
2. 严格对齐 docs/architecture/03-product-ui-design.md 和 docs/design/ui-reference-prototype.html 的最新浅色桌面视觉重构现有 S01–S10 真实组件；
3. 严守“零假控件”铁律：S12–S17 尚未开发的按钮和菜单一律留白，绝不塞任何死按钮或假状态；单文件有效代码 <= 300 行，禁止硬编码 #hex；
4. 完成后运行 `pnpm harness:check -- --allow-core RFC-003 --ui`，确保单测、构建和 Playwright 四宫格截图全部绿灯，并按 .husky/commit-msg 格式完成原子提交。
```

### 方式 B：让 Antigravity 按 `S11 → S17` 队列连续自主完成全部切片

当 `S11` 验收满意后（或希望直接全自动串行跑完整个路线图），发给 Antigravity：

```text
请加载并严格遵循 .agents/skills/codex-slice-runner/SKILL.md、AGENTS.md、docs/architecture/03-product-ui-design.md 与 docs/rfcs/RFC-003-to-006-approved.md。
请按顺序逐个切片串行开发并提交 S12 → S13 → S14 → S15 → S16 → S17（对应 specs/S12-*.md 至 specs/S17-*.md）：
- 每开发一个切片，必须先完成该切片的契约、后端/Electron IPC 与 Vitest 单测/安全测试，再挂载对应的前端 UI 控件（未轮到的切片入口继续留白，绝不提前塞假控件）；
- 每个切片写完后必须独立运行对应的 `pnpm harness:check`（S12 传 `--allow-core RFC-004 --ui`，S13/S15 传 `--allow-core RFC-005 --ui`，S14/S17 传 `--ui`，S16 传 `--allow-core RFC-006 --ui`），全绿后再按 .husky/commit-msg 规范生成独立 Git Commit，然后再进入下一个切片；
- 若任一切片触发 3 次熔断（退出码 42），立即停手向我汇报 .artifacts/handover-report.md。
```
