#!/usr/bin/env node
/**
 * One-click idempotent installer for Plan 1 V4 Autonomous Harness Kit (v2.1) on 009-ts-monorepo-core.
 * Usage: node scripts/install-kit.mjs [--skip-install]
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const skipInstall = process.argv.includes('--skip-install');

function patchRootPackageJson() {
  const pkgPath = path.join(ROOT, 'package.json');
  if (!fs.existsSync(pkgPath)) {
    throw new Error('未在当前目录找到根目录 package.json，请在 ai-chat-agent 仓库根目录运行。');
  }
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8'));
  pkg.scripts = {
    ...pkg.scripts,
    'test:ui': 'playwright test',
    'harness:check': 'node scripts/harness.mjs check',
    'harness:autopilot': 'node scripts/harness.mjs autopilot',
    'harness:bisect': 'node scripts/harness.mjs bisect',
    'harness:reset': 'node scripts/harness.mjs reset',
    prepare: 'husky',
  };
  fs.writeFileSync(pkgPath, `${JSON.stringify(pkg, null, 2)}\n`, 'utf8');
  console.log('✔ 已更新根目录 package.json scripts (test:ui / harness:* / prepare)');
}

function patchWebPackageJson() {
  const webPkgPath = path.join(ROOT, 'apps/web/package.json');
  if (!fs.existsSync(webPkgPath)) return;
  const webPkg = JSON.parse(fs.readFileSync(webPkgPath, 'utf8'));
  if (webPkg.scripts?.dev && webPkg.scripts.dev !== 'vite') {
    webPkg.scripts.dev = 'vite';
    fs.writeFileSync(webPkgPath, `${JSON.stringify(webPkg, null, 2)}\n`, 'utf8');
    console.log('✔ 已移除 apps/web/package.json dev 脚本中硬编码的 --port 5173，交由 vite.config.ts 动态控制');
  }
}

function patchGitignore() {
  const giPath = path.join(ROOT, '.gitignore');
  if (!fs.existsSync(giPath)) return;
  const content = fs.readFileSync(giPath, 'utf8');
  if (!content.includes('.artifacts/')) {
    fs.writeFileSync(giPath, `${content.trimEnd()}\n\n# Autonomous harness & UI screenshots\n.artifacts/\n`, 'utf8');
    console.log('✔ 已将 .artifacts/ 写入 .gitignore');
  }
}

function patchWebViteConfig() {
  const vitePath = path.join(ROOT, 'apps/web/vite.config.ts');
  if (!fs.existsSync(vitePath)) return;
  const current = fs.readFileSync(vitePath, 'utf8');
  if (current.includes('API_PROXY_TARGET')) return;
  const updated = `import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

const webPort = Number(process.env.WEB_PORT ?? '5173');
const apiTarget = process.env.API_PROXY_TARGET ?? 'http://127.0.0.1:8000';

export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    host: '127.0.0.1',
    port: webPort,
    strictPort: true,
    proxy: {
      '/api': {
        target: apiTarget,
        changeOrigin: true,
      },
    },
  },
});
`;
  fs.writeFileSync(vitePath, updated, 'utf8');
  console.log('✔ 已升级 apps/web/vite.config.ts（默认 127.0.0.1:5173，支持 WEB_PORT=15173 隔离测试）');
}

function patchWebMainTsx() {
  const mainPath = path.join(ROOT, 'apps/web/src/main.tsx');
  if (!fs.existsSync(mainPath)) return;
  const current = fs.readFileSync(mainPath, 'utf8');
  if (current.includes('tokens.css')) return;
  const updated = current.replace(
    "import './index.css';",
    "import './index.css';\nimport './core/styles/tokens.css';",
  );
  fs.writeFileSync(mainPath, updated, 'utf8');
  console.log('✔ 已在 apps/web/src/main.tsx 引入 ./core/styles/tokens.css');
}

function patchAppTsxErrorOrder() {
  const appPath = path.join(ROOT, 'apps/web/src/App.tsx');
  if (!fs.existsSync(appPath)) return;
  const current = fs.readFileSync(appPath, 'utf8');
  const buggy = `      finishStreaming(errorMessage);
      await loadSession(targetSessionId);`;
  const fixed = `      await loadSession(targetSessionId);
      finishStreaming(errorMessage);`;
  if (current.includes(buggy)) {
    fs.writeFileSync(appPath, current.replace(buggy, fixed), 'utf8');
    console.log('✔ 已修复 apps/web/src/App.tsx 流式错误横幅被 loadSession 立即清空的竞态 Bug');
  }
}

function installDependencies() {
  if (skipInstall) {
    console.log('ℹ 已跳过依赖安装 (--skip-install)');
    return;
  }
  const registry = process.env.NPM_REGISTRY ?? 'https://registry.npmmirror.com';
  const pwMirror = process.env.PLAYWRIGHT_DOWNLOAD_HOST ?? 'https://npmmirror.com/mirrors/playwright';
  const commitHookBackup = fs.readFileSync(path.join(ROOT, '.husky/commit-msg'), 'utf8');
  const preCommitBackup = fs.readFileSync(path.join(ROOT, '.husky/pre-commit'), 'utf8');

  const steps = [
    {
      cmd: `pnpm add -D -w husky @playwright/test --registry=${registry}`,
      env: process.env,
    },
    {
      cmd: 'pnpm exec husky',
      env: process.env,
    },
    {
      cmd: 'pnpm exec playwright install chromium',
      env: { ...process.env, PLAYWRIGHT_DOWNLOAD_HOST: pwMirror },
    },
  ];

  for (const step of steps) {
    console.log(`▶ 执行: ${step.cmd}`);
    const res = spawnSync(step.cmd, { cwd: ROOT, shell: true, stdio: 'inherit', env: step.env });
    if (res.status !== 0) {
      throw new Error(`命令执行失败: ${step.cmd}`);
    }
  }

  fs.writeFileSync(path.join(ROOT, '.husky/commit-msg'), commitHookBackup, { mode: 0o755 });
  fs.writeFileSync(path.join(ROOT, '.husky/pre-commit'), preCommitBackup, { mode: 0o755 });
  console.log('✔ 已激活 .husky/commit-msg 与 .husky/pre-commit 门禁钩子');
}

patchRootPackageJson();
patchWebPackageJson();
patchGitignore();
patchWebViteConfig();
patchWebMainTsx();
patchAppTsxErrorOrder();
installDependencies();
console.log('\n🎉 Plan 1 V4 (v2.1) 自主迭代套件装配完成！首次提交基线请运行: pnpm harness:check -- --allow-core RFC-001 --ui');
