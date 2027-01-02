# Plan 1 V4 自主迭代套件快速上手指南（v2.1 零坑修订版）

## 1. 一键安装（仅首次执行一次，内置国内镜像加速）

将压缩包解压覆盖到 `ai-chat-agent` 仓库根目录（确保处于 `009-ts-monorepo-core` 分支），在根目录终端运行：

```powershell
node scripts/install-kit.mjs
```

该脚本自动幂等完成：
1. 注入 `pnpm test:ui`、`pnpm harness:check`、`pnpm harness:autopilot`、`pnpm harness:bisect`、`pnpm harness:reset` 脚本；
2. 移除 `apps/web/package.json` 中硬编码的 `--port 5173`，配合 `apps/web/vite.config.ts` 支持 `WEB_PORT=15173` / `API_PROXY_TARGET=http://127.0.0.1:18000` 独立 E2E 端口，绝不与日常 `pnpm dev` 冲突；
3. 升级 `eslint.config.mjs`：为 `scripts/**/*.mjs` 声明 Node 全局变量防 `no-undef`，并用路径解析规则 `architecture/no-cross-slice-imports` 放行同切片内部 `../` 导入与 `../../core/*` 导入、精准拦截跨切片 `features/<B>` 导入（无需额外配 TS 路径别名，完美兼容后端 `NodeNext`）；
4. 在 `apps/web/src/main.tsx` 引入 `tokens.css`，修复 `App.tsx` 流式错误横幅被 `loadSession` 清空的竞态 Bug；
5. 默认使用 `registry.npmmirror.com` 与 Playwright 国内镜像极速安装 `husky`、`@playwright/test` 与 Chromium，激活 `.husky/commit-msg` 与 `.husky/pre-commit`。

## 2. 验收并提交套件基线（首次落盘涉及死锁区，带 `--allow-core RFC-001`）

```powershell
pnpm harness:check -- --allow-core RFC-001 --ui
```

全部通过后将自动输出：
- 四宫格暗/亮截图：`.artifacts/ui-check/`
- 30 秒分级快审摘要卡：`.artifacts/review-card.md`（直接复制其中的规范 Commit Message 提交基线即可）

## 3. 让 Codex 全自动迭代单个切片（编码 → 门禁 → 自愈 → 独立盲审）

```powershell
# 先用 --dry-run 预览指令
pnpm harness:autopilot -- --spec specs/S03-composer-slider.md --dry-run

# 正式启动全自动闭环（本机需已安装并登录 codex CLI）
pnpm harness:autopilot -- --spec specs/S03-composer-slider.md
```
