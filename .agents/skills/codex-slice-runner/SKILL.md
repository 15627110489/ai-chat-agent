---
name: "codex-slice-runner"
description: "Autonomous vertical-slice executor for ai-chat-agent (S11-S17). Enforces Light-First Codex Desktop UI fidelity, Zero Fake Controls, <=300 code lines per file, Core Locked Zone RFC gates, and pnpm harness:check verification."
---

# Codex Desktop Vertical-Slice Runner (`S11–S17`)

执行 `ai-chat-agent` 仓库 `S11` 至 `S17` 任何切片任务时，必须严格遵守以下工作流：

## 1. 必读上下文（按需最小化加载）
1. 先读根目录 `AGENTS.md`（工程宪法与死锁区边界）。
2. 读 `docs/architecture/03-product-ui-design.md` 与 `docs/design/chatgpt-tokens.md`（最新浅色优先视觉与交互规范；可参考 `docs/design/ui-reference-prototype.html`）。
3. 读当前指派的单一切片规格书 `specs/S<NN>-*.md`（若 `Touch-Core` 为 `yes (RFC-00X)`，同步查阅 `docs/rfcs/RFC-003-to-006-approved.md`）。

## 2. 五条不可妥协的编码铁律
1. **零假控件（Zero Fake Controls）**：只渲染当前切片及此前切片已经有真实后端 API、Zustand Store 或 Electron IPC 支撑的按钮与菜单。后续切片尚未开发的功能入口必须 `return null` 留白，严禁塞空壳图标、`alert('TODO')` 或伪开关。
2. **每次只落一个切片**：严禁跨切片顺手大改无关目录。
3. **禁止硬编码色值与跨切片耦合**：`apps/web/src/features/**` 严禁出现 `#hex` / `rgb()` / `hsl()`（必须使用 `var(--*)`）；`features/<A>` 严禁导入 `features/<B>`。
4. **单文件 ≤ 300 有效代码行**：新建或修改组件前先拆分职责（如将 Popover、列表项、Hook 拆为独立小文件），严禁写 `any`、`@ts-ignore`、`eslint-disable`。
5. **保护既有 E2E 测试锚点**：必须保留 `e2e/ui-verify.spec.ts` 依赖的全部 `data-testid`（如 `composer-input`、`composer-send-btn`、`new-chat-btn`、`reasoning-card`、`tool-card`、`right-rail`）与 Mock 引擎输出关键字。

## 3. 交付前强制机器门禁与结构化提交
1. 代码与单元/安全测试写完后，必须在仓库根目录运行：
   - 无死锁区改动切片（`S14`、`S17`）：
     `pnpm harness:check -- --ui`
   - 含预批 RFC 死锁区改动切片（`S11`→`RFC-003`, `S12`→`RFC-004`, `S13`/`S15`→`RFC-005`, `S16`→`RFC-006`）：
     `pnpm harness:check -- --allow-core RFC-00X --ui`
2. 确认 `.artifacts/review-card.md` 生成且退出码为 `0` 后，按 `.husky/commit-msg` 强制规范进行原子提交：
   ```text
   feat(<slice-name>): <简明中文或英文摘要>

   Scope-Files: <逗号分隔的主要改动路径>
   Touch-Core: no 或 yes (RFC-00X)
   Fix-Code: none
   Test-Added: <新增或更新的测试文件路径>
   Verify: pnpm harness:check --ui passed
   ```
3. 若同一任务连续 3 次未通过 `pnpm harness:check` 触发退出码 `42` 熔断，立即停止盲目重试并向用户汇报 `.artifacts/handover-report.md`。
