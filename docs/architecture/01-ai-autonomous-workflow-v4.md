# 方案一：AI 自主迭代与解 Bug 研发协作方案（V4 桌面端工程定稿版）

> **适用对象**：技术负责人、架构师、AI 编码代理（Codex CLI / SDK）
> **对齐基线**：`009-ts-monorepo-core` 纯 TS Monorepo + Electron 桌面端架构 + 2026 大厂 Harness Engineering 实践（OpenAI / Stripe / Runway）
> **核心理念**：用**分层上下文地图**防止规则腐烂，用**外部强检门禁 + 独立盲审代理 + 30 秒分级快审**解放稀缺人力，用**永久 TDD 回归锁 + 结构化原子提交**根治老 Bug 反复复现。

---

## 1. 破局逻辑：从“对话式写代码”升级为“确定性软件工厂”

团队与个人在高频使用 AI 编程时，最容易死在四个工程泥潭里：**上下文越塞越臭、Review 严重过载、修过的老 Bug 反复复现、架构悄悄熵增漂移**。V4 版结合 2026 年头部工程团队实证经验，在原 V3 基础上补齐了**上下文分层、独立盲审、Electron 桌面安全门禁与周期性反漂移治理**：

| 一线真实失控根因 | 传统做法为何失效 | V4 方案的工程破局手段 |
| :--- | :--- | :--- |
| **1. 指令手册腐烂，AI 顾此失彼** | 把所有细节塞进千行 `AGENTS.md`，挤占上下文窗口且规则迅速过期 | **分层上下文地图（Context Map）**：根目录 `AGENTS.md` 严控 `≤ 150` 行只当“红线地图”，UI 规范下沉至 `chatgpt-tokens.md`，单切片需求下沉至 `specs/<slice>.md` 按需加载 |
| **2. Review 过载，人沦为肉眼 Linter** | 动辄几百行混合 Diff，语法、配色、耦合全靠人肉逐行挑刺 | **机器先审 80% + 独立盲审代理挑刺 + 人类 30 秒分级快审**：门禁全绿后先过一轮无历史记忆的 Reviewer Agent 对抗盲审，人类只审摘要卡、测试有效性与截图 |
| **3. 老 Bug 修完又犯，不知谁改崩的** | 只改业务代码不补锁定测试；Commit 全是 `fix bug` 无法溯源 | **永久 TDD 回归锁 + 结构化 Commit 二分溯源**：无红灯复现测试禁止合入修复；`.husky/commit-msg` 强锁 5 个元数据，`git bisect` 10 秒锁定肇事提交 |
| **4. 桌面端与 UI 样式越改越漂移** | AI 随手写 `#hex` 色值、魔法像素，或在 Electron 暴露危险 Node 接口 | **视觉 Token 死锁 + 链路 C/D 专项门禁**：ESLint 禁硬编码色值，Playwright 强验双主题 × 双视口零溢出，专项单测锁死 Electron `preload.ts` 沙盒边界 |
| **5. 长期迭代产生大量样板垃圾（AI Slop）** | AI 不断复制仓库内已有的次优写法，跨切片出现重复工具代码 | **每 5 切片反漂移巡检（Anti-Slop GC）**：每合入 5 个功能切片固定触发 1 次纯重构收敛，清理重复辅助函数、僵尸类型与冗余样式 |

**对外 30 秒讲法**：
我们不靠口头 Prompt 约束 AI，而是把仓库改造成一套**“分层地图引路、机器门禁强检、盲审代理前置挑刺、人类 30 秒分级快审、老 Bug 用测试永久锁死”**的确定性流水线，让 AI 在隔离切片和独立 Worktree 里稳定交付桌面级产品。

---

## 2. 全链路五泳道协作主流程图

```mermaid
flowchart TB
    subgraph L1["1. 人类架构师（低频高杠杆：定骨架 · 批 RFC · 30秒快审 · 熔断拍板）"]
        H1["① 下发单切片 Spec<br/>锁定核心契约与视觉 Token<br/>分配独立分支或 git worktree"]
        H2["RFC 架构提案审批<br/>死锁区修改 / 新依赖 / 二选一争议"]
        H3["强制熔断 · 人工接管拍板<br/>审阅失败诊断报告与肇事 Commit"]
        H4["⑦ 分级审查与合并<br/>L1 快审 (30秒): Touch-Core:no<br/>L2 精审 (3-5分钟): 涉死锁区 / 桌面安全"]
    end

    subgraph L2["2. 生成代理 Builder Agent（Codex CLI · 切片自治 · 溯源自愈）"]
        A1["② 权限预检与按需加载上下文<br/>读 AGENTS.md (≤150行) + 目标切片 Spec<br/>涉 UI 按需读 chatgpt-tokens.md"]
        A2["③ 四轨隔离编码与测试<br/>链路A 新切片 · 链路B 解Bug(TDD)<br/>链路C 调UI · 链路D 桌面壳与IPC"]
        A3["Self-Debugging 自愈循环 (上限 2-3 轮)<br/>读 dev.jsonl + git bisect 定位根因<br/>→ 补必败回归测试 → 打最小补丁"]
        D2{"触发熔断三红线?<br/>① 同报错连修 ≥ 3 次失败<br/>② 需改死锁区核心契约/表/Preload<br/>③ 需求模糊或存在架构争议"}
    end

    subgraph L3["3. 机器验证裁判（外部强检 · 拒绝口头自觉）"]
        M1["④ L1 极速总门禁 pnpm verify (&lt;3s)<br/>ESLint (≤300行/禁跨导/禁硬编码色值)<br/>+ tsc --noEmit + 全量回归 Vitest"]
        M2["⑤ L2/L3 专项门禁<br/>L2: Playwright 双主题×双视口截图 + 0报错<br/>L3: Electron IPC 安全校验 + 真实运行时冒烟"]
        D1{"机器门禁全绿?"}
    end

    subgraph L4["4. 独立盲审代理 Blind Reviewer（零历史上下文对抗挑刺）"]
        R1["⑥ 只读 git diff + Spec + 视觉规范<br/>查假单测 / 越界改动 / 漏判异常 / 视觉偏差<br/>通过后签发《审前自检摘要卡》"]
        DR{"盲审无阻塞问题?"}
    end

    subgraph L5["5. 取证与溯源基线底座"]
        E1["双回路现场取证与回放<br/>data/logs/dev.jsonl (turnId + 域错误码)<br/>POST /api/dev/client-log · MOCK_ENGINE=1"]
        E2["⑧ 精确 Commit 二次门禁 &amp; 原子合入<br/>commit-msg 钩子强检 5 个 Trailer<br/>最终合并 SHA 重跑 pnpm verify 锁死基线"]
    end

    H1 --> A1
    A1 -- "涉死锁区 / 加依赖 / 存疑" --> H2
    H2 -- "批准执行" --> A2
    A1 -- "落在切片自治区" --> A2
    E1 -. "日志取证 / 确定性回放" .-> A2
    E1 -. "turnId / git bisect" .-> A3
    A2 --> M1 --> M2 --> D1
    D1 -- "✘ 任一失败" --> D2
    D2 -- "否 (边界内)" --> A3 --> A2
    D2 -- "是 (触发熔断)" --> H3 --> A2
    D1 -- "✔ 全绿" --> R1 --> DR
    DR -- "✘ 发现硬伤 (限返工1轮)" --> A2
    DR -- "✔ LGTM + 摘要卡" --> H4 --> E2
```

---

## 3. 上下文分层架构与分级锁定矩阵

### 3.1 三层上下文地图（防止 `AGENTS.md` 膨胀腐烂）

| 层级 | 文件路径 | 行数预算 | 加载时机与职责 |
| :--- | :--- | :--- | :--- |
| **L0 全局宪法地图** | `AGENTS.md` | **≤ 150 行** | **每次必读**：只放仓库拓扑、死锁区清单、门禁命令、3 次熔断规则与文档索引指针 |
| **L1 领域死锁规范** | `docs/design/chatgpt-tokens.md`<br/>`docs/roadmap/slices.md` | 按需查阅 | **涉 UI / 排期时按需读取**：定义暗/亮语义 Token、排版间距、Electron 尺寸与强制 `data-testid` |
| **L2 单切片执行单** | `specs/<slice-id>.md` | **≤ 120 行** | **当前任务独占读取**：仅描述当前切片的输入输出契约、边界条件与必测断言，做完即归档 |

### 3.2 目录级分级锁定（适配 Web + Electron 桌面全栈）

- **核心死锁区（改动必走 RFC 提案 + L2 逐行精审）**：
  - 工程与门禁：`AGENTS.md`、`eslint.config.mjs`、`.husky/commit-msg`、`playwright.config.ts`
  - 视觉真源：`docs/design/chatgpt-tokens.md`、`apps/web/src/core/styles/tokens.css`
  - 核心契约：`packages/contracts/src/core/**`（含 `chat.ts`、`message.ts`、`sse.ts`、`errors.ts`、`desktop.ts`）
  - 后端微内核底座：`apps/server/src/core/db/schema.ts`、`apps/server/src/core/engine/types.ts`
  - 桌面安全桥接：`apps/desktop/src/preload.ts`、`apps/desktop/src/security/**`
  - 安全红线单测：所有 `*.security.test.ts`（严禁删减或放宽任何断言）
- **切片自治区（Builder Agent 自主实现 + 机器全绿 + 盲审通过后 L1 30 秒快审）**：
  - 切片契约：`packages/contracts/src/features/<name>.ts`
  - 后端切片：`apps/server/src/features/<name>/**`（独立 `schema.ts`、`service.ts`、`routes.ts`、`*.test.ts`）
  - 前端切片：`apps/web/src/features/<name>/**`（独立 `store.ts`、`api.ts`、UI 组件、`*.test.ts`）
  - 桌面非安全桥接功能：`apps/desktop/src/features/<name>/**`（如托盘菜单、快捷键绑定、窗口尺寸记忆）

### 3.3 30 秒分级快审与操作权限矩阵

| 审核档位 | 触发条件 | 人类审查焦点（严控耗时） | 机器与盲审代理已替你拦截的内容 |
| :--- | :--- | :--- | :--- |
| **L1 极速快审（30 秒）** | `Touch-Core: no` + 仅动 1 个切片 + 机器门禁与盲审全绿 | 1. 扫《审前自检摘要卡》确认改动范围；<br/>2. 看新增 `*.test.ts` 是否测到真实业务分支；<br/>3. 涉 UI 扫一眼 `.artifacts/ui-check/` 暗/亮四宫格截图 | 单文件 `≤ 300` 行、零 `any`、禁跨切片导入、禁硬编码色值、全量回归单测、零 Console/Page 报错、零横向溢出 |
| **L2 重点精审（3–5 分钟）** | `Touch-Core: yes` / 新增 npm 依赖 / 触碰 `apps/desktop` 主进程或鉴权路径 | 逐行审查核心契约兼容性、SQLite 迁移安全性、Electron `contextBridge` 暴露面与 Token 校验逻辑 | 基础语法、类型对齐与历史单元测试 |

| 日常操作动作 | 权限归属 | 执行红线 |
| :--- | :--- | :--- |
| 在目标切片自治区内新建/修改代码、样式与测试 | **AI 直接执行** | 单文件 `≤ 300` 行、不碰 `core/store/`、只用 `tokens.css` 语义变量 |
| 在 `contracts/src/features/<name>.ts` 新增切片 Schema | **AI 直接执行** | 必须使用 Zod 强校验并配齐正反例单测 |
| 运行 `pnpm verify`、`pnpm test:ui`、`git log` / `git bisect` | **AI 直接执行** | 摘要卡必须附真实命令退出码与关键输出，严禁口头虚报 |
| 修改任何死锁区文件、微内核 `core/` 或新增 npm 依赖 | **先提 RFC 等批** | 立即停手输出「模板 2」，未经批准严禁擅自改动 |
| 需求存在 2 种以上架构/交互取舍 | **先提 RFC 等批** | 给出 A/B 方案对比与推荐意见，交由人类二选一 |
| 删改失败测试、写死假返回值、加 `any` / `@ts-ignore` / `eslint-disable` | **绝对禁止** | 视为严重工程作弊，直接回滚重做 |
| 改写本机 `~/.codex/config.toml` 或在 Electron 渲染层开启 `nodeIntegration` | **绝对禁止** | 由 `*.security.test.ts` 永久锁死 |

---

## 4. 并行 Worktree 隔离、结构化提交与 10 秒破案机制

### 4.1 本地多切片并行隔离规范（个人版“预热沙箱”）

当同时推进 2–3 个互不依赖的自治区切片（例如一边改 `slash-tools`，一边做 `projects` 后端切片）时，严禁在同一工作目录混改，统一使用 `git worktree` + 隔离环境变量：

1. **目录隔离**：`git worktree add ../wt-<slice> -b feat/<slice>`，每个 Codex CLI 实例独占一个 Worktree。
2. **端口与数据隔离**：测试与预览脚本支持 `PORT=0`（或显式指定偏移端口）及独立 `DATA_DIR=.artifacts/data-<slice>`，彻底避免多实例并发跑 `pnpm test:ui` 时撞端口或锁死同一个 SQLite 文件。
3. **合并精确重验（Exact-SHA Gate）**：分支合入主线前，必须在 rebase/merge 后的**最终精确 Commit** 上重跑一次 `pnpm verify`（涉 UI 加跑 `pnpm test:ui`），严禁“先过审、后补推未检代码”。

### 4.2 强制 Commit Message 模板（`.husky/commit-msg` 强拦）

```text
<type>(<slice>): <一句话说清做了什么，3–72 字符>

Scope-Files: <核心改动文件或模块，限 1–3 项>
Touch-Core: no | yes (RFC-<编号>)
Fix-Code: <关联错误码 ERR_XXX 或 Bug 编号；非修 Bug 填 none>
Test-Added: <新增或更新的防回归测试文件#用例名；纯文档/配置填 none>
Verify: pnpm verify ✔ | web-build ✔/skip | test:ui ✔/skip
```

- **`<type>` 枚举**：`feat` | `fix`（强制要求 `Fix-Code` 与 `Test-Added` 不得为 `none`）| `ui` | `refactor` | `test` | `chore`。
- **`<slice>` 枚举**：垂直切片目录名（如 `sidebar`、`composer`、`canvas`、`memory`、`projects`、`mcp`、`desktop`），微内核填 `core`，公共契约填 `contracts`。

### 4.3 测试问题复现时 AI 10 秒破案三步法

1. **现场日志定位（2 秒）**：读取 `data/logs/dev.jsonl` 提取故障请求的 `turnId`、域错误码（如 `ERR_CODEX_TURN_FAILED`）与前端上报栈（`/api/dev/client-log`）。
2. **结构化历史与二分抓真凶（8 秒）**：
   - 按切片或错误码秒筛：`git log --grep="(composer)" -n 10 --stat` 或 `git log --grep="ERR_CHAT_TURN_IN_PROGRESS" -p`。
   - 写出必败复现单测后自动二分：`git bisect start HEAD <已知正常SHA>` + `git bisect run pnpm --filter @app/server exec vitest run <复现测试路径>`。
3. **永久回归锁合入**：最小补丁连同复现测试原子提交，该用例永久并入 `pnpm verify`（`< 3s`），同类 Bug 复现率归零。

---

## 5. 四条标准作业链路（SOP）

### 链路 A：新功能切片自主迭代 SOP
1. **派单**：人类按「模板 1」下发单切片 Spec（明确自治区目录与验收断言）。
2. **预检**：Builder Agent 核对死锁区与依赖，零越界则按“契约 Schema → 后端切片与内存库单测 → 前端切片与 Slot 挂载”顺序实现。
3. **机器门禁**：本地跑通 `pnpm verify` 与 `pnpm --filter @app/web build`（涉 UI 跑 `pnpm test:ui`）。
4. **对抗盲审**：独立 Reviewer 会话审查 `git diff`，修正盲审指出的硬伤后生成《审前自检摘要卡》。
5. **快审合入**：人类 30 秒核对摘要卡、测试与截图，按规范原子提交。

### 链路 B：TDD 确定性解 Bug 自愈 SOP

```mermaid
stateDiagram-v2
    [*] --> 取证与溯源: 故障暴露或复现
    取证与溯源 --> 根因归因: 读 dev.jsonl (turnId/错误码) + git log/bisect 锁定肇事提交
    根因归因 --> 红灯复现: 用 2-3 句话写明逻辑漏洞
    红灯复现 --> 最小补丁: 先写 1 个必败回归测试并亲眼确认红灯
    最小补丁 --> 门禁重验: 仅修改根因最小范围代码 (禁顺手重构无关文件)
    门禁重验 --> 盲审与锁死: pnpm verify 全绿 (回归用例永久入库)
    门禁重验 --> 熔断计数: 仍失败 (retry_count += 1)
    熔断计数 --> 根因归因: retry_count < 3 且未触碰死锁区
    熔断计数 --> 强制熔断: retry_count >= 3 或需改死锁区/架构争议
    强制熔断 --> [*]: 输出「模板 3」人工接管报告 (附肇事 SHA)
    盲审与锁死 --> [*]: 附摘要卡快审 → 规范化原子提交
```

### 链路 C：前端 UI 对标 ChatGPT 视觉微调 SOP
1. **Token 强约束**：一律引用 `tokens.css` 语义变量，严禁 `#hex`、`rgb()` 或非 4px 栅格魔法间距；动态数字一律启用 `tabular-nums`。
2. **四剧本确定性回放**：在 `MOCK_ENGINE=1` 下驱动 `/mock-reasoning`、`/mock-tools`、`/mock-canvas`、`/mock-error`，关键节点挂载 `chatgpt-tokens.md` 第 8.1 节规定的 `data-testid`。
3. **四宫格截图自检**：`pnpm test:ui` 自动在 `1280×820` 与 `960×640` 下截取 `dark` / `light` 四张图至 `.artifacts/ui-check/`，强制断言 `console.error === 0`、`pageerror === 0`、`scrollWidth <= innerWidth`。

### 链路 D：Electron 桌面壳与原生能力迭代 SOP
1. **IPC 契约先行**：新增原生能力（如全局快捷键、窗口截图、托盘控制）必须先通过 RFC 在 `packages/contracts/src/core/desktop.ts` 定义入参出参 Schema，并在 `apps/desktop/src/preload.ts` 以最小白名单暴露给 `window.desktopApi`。
2. **前端优雅降级**：`apps/web` 通过 `window.desktopApi?.xxx` 可选链调用桌面能力；在纯浏览器开发态（`pnpm test:ui`）提供 Mock Stub，确保 Web E2E 与 Electron 桌面端双端兼容。
3. **安全基线必测**：每次改动 `apps/desktop` 必须跑通桌面安全单测（验证 `nodeIntegration: false`、`contextIsolation: true`、`sandbox: true`、本地 API 校验 `X-Desktop-Token`、外链仅允许 `https:`/`mailto:`）。

---

## 6. 机器裁判金字塔与周期性反漂移机制

### 6.1 四层机器裁判金字塔

| 层级 | 命令 | 目标耗时 | 触发时机 | 拦截目标 |
| :--- | :--- | :--- | :--- | :--- |
| **L1 极速总门禁** | `pnpm verify` | **< 3 秒** | 每次改代码必跑 + 提交前重跑 | 拦超 300 行、`any`、跨切片偷导、硬编码色值、类型错及全部历史回归 Bug |
| **L2 视觉与交互门禁** | `pnpm test:ui` | **< 15 秒** | 改 `apps/web` / 样式必跑 | 拦布局溢出、暗/亮失真、交互断链、Console/Page 异常，产出四宫格截图 |
| **L3 桌面安全与握手冒烟** | `pnpm test:smoke` | **~10 秒** | 改 `core/engine` / MCP / `apps/desktop` 必跑 | 拦子进程路径错误、Codex/MCP stdio 握手断包、Electron IPC 越权暴露 |
| **L4 反漂移巡检（GC）** | 专项重构切片 | 每 5 个切片 1 次 | 每完成 5 个功能切片后执行 | 清理跨文件重复辅助逻辑、未引用导出、过时注释与冗余 CSS 类 |

---

## 7. 五套标准化交接模板（可直接复制使用）

### 模板 1：单切片任务 Spec（人类 → Builder Agent）

```markdown
## 任务目标
实现 `<切片名>` 切片的 `<具体功能>`（对齐 `docs/roadmap/slices.md` 编号 `Sxx`）。

## 上下文按需读取
- 必读：`AGENTS.md`
- 按需：`docs/design/chatgpt-tokens.md`（涉 UI 必读）

## 允许改动范围（切片自治区）
- 契约：`packages/contracts/src/features/<切片名>.ts`
- 后端：`apps/server/src/features/<切片名>/**`
- 前端：`apps/web/src/features/<切片名>/**`
（若需触碰核心死锁区或新增 npm 依赖，立即停手按「模板 2」提 RFC）

## 验收与交付要求
1. 正常路径与异常边界断言：...
2. 必带 `data-testid`：...
3. 跑通 `pnpm verify`（涉前端加跑 `pnpm --filter @app/web build && pnpm test:ui`），输出「模板 4」《审前自检摘要卡》。
```

### 模板 2：核心死锁区变更提案 RFC（Builder Agent → 人类审批）

```markdown
## 架构/死锁区变更提案（RFC-xxx）
- **申请修改的受保护文件**：`<精确路径>`
- **变更原因**：为何无法在切片自治区或通过现有 Slot/Contributor 扩展完成？
- **方案对比**：方案 A（推荐）vs 方案 B 的侵入性与风险对比
- **影响评估**：受影响的表结构 / IPC 接口 / 既有测试清单
- **最小 Diff 草案**：
  (diff)
请确认是否批准按方案 A 执行？
```

### 模板 3：3 次熔断人工接管报告（Builder Agent → 人类拍板）

```markdown
## 触发熔断 · 人工接管诊断报告
- **触发红线**：[ ] 同报错连修 3 次失败  [ ] 需改死锁区  [ ] 需求/架构二义性
- **复现与溯源现场**：
  - 复现命令：`pnpm ...`
  - 错误码 / `turnId`：`ERR_...` / `turn_...`（源自 `data/logs/dev.jsonl`）
  - 疑似肇事提交（`git bisect`）：`<commit_sha>` `<subject>`
- **已尝试的修复记录**：
  1. 尝试 1：... → 失败原因：...
  2. 尝试 2：... → 失败原因：...
  3. 尝试 3：... → 失败原因：...
- **根因推测与请求人类拍板的 1–2 个问题**：
  1. ...
```

### 模板 4：审前自检摘要卡（AI → 人类 30 秒分级快审）

```markdown
## 审前自检摘要卡（审核档位：L1 快审 / L2 精审）
- **切片**：`<slice>`  |  **Touch-Core**：`no` / `yes (RFC-xxx)`
- **改动文件清单**（共 N 个文件，最大单文件 M 行 ≤ 300 行）：
  - `<path>`（改动职责）
- **防回归测试锁**：新增/更新 `<test-file>#<case-name>`
- **门禁真实输出**：`pnpm verify` ✔ | `web build` ✔ | `pnpm test:ui` ✔（0 console/page error，四宫格截图已输出至 `.artifacts/ui-check/`）
- **盲审结果**：独立盲审已通过（已修复盲审指出的 X 项边界问题）
- **建议规范 Commit Message**：
  feat(<slice>): ...

  Scope-Files: ...
  Touch-Core: no
  Fix-Code: none
  Test-Added: ...
  Verify: pnpm verify ✔ | web-build ✔ | test:ui ✔
```

### 模板 5：独立盲审代理挑刺指令（人类/脚本 → 全新无上下文会话）

```markdown
你现在是严格的 Blind Reviewer，没有参与刚才的编码。请仅阅读当前工作区的 `git diff`、`AGENTS.md` 和 `docs/design/chatgpt-tokens.md`，逐项核查：
1. 是否越界修改了核心死锁区文件或跨 `features/` 目录直接导入？
2. 是否存在硬编码 `#hex`/`rgb()` 色值、魔法像素、`any`/`@ts-ignore` 或超过 300 行的文件？
3. 新增的 `*.test.ts` 是否真正断言了核心逻辑与异常分支（而非空壳假测试）？
4. 异步流中断、并发请求或空输入边界是否存在未处理异常？
若全部合规仅回复 `LGTM`；若发现问题，仅列出**必须阻塞合并的修改项（精确到文件与行号）**，不写客套话。
```
