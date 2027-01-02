#!/usr/bin/env node
/**
 * Plan 1 V4 Autonomous Harness Orchestrator
 * Subcommands:
 *   node scripts/harness.mjs check [--ui] [--allow-core RFC-xxx]
 *   node scripts/harness.mjs autopilot --spec <specs/Sxx.md> [--allow-core RFC-xxx] [--dry-run]
 *   node scripts/harness.mjs bisect --test <vitest-file> [--good <sha>]
 *   node scripts/harness.mjs reset
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const ARTIFACTS = path.join(ROOT, '.artifacts');
const STATE_FILE = path.join(ARTIFACTS, 'harness-state.json');
const FAILURE_FILE = path.join(ARTIFACTS, 'last-failure.json');
const HANDOVER_FILE = path.join(ARTIFACTS, 'handover-report.md');
const REVIEW_CARD_FILE = path.join(ARTIFACTS, 'review-card.md');
const MAX_STRIKES = 3;

const LOCKED_EXACT = new Set([
  'AGENTS.md',
  'eslint.config.mjs',
  'playwright.config.ts',
  'scripts/harness.mjs',
  'scripts/verify-commit-msg.mjs',
  'docs/design/chatgpt-tokens.md',
  'apps/web/src/core/styles/tokens.css',
  'apps/server/src/core/db/schema.ts',
  'apps/server/src/core/engine/types.ts',
  'apps/desktop/src/preload.ts',
]);

const LOCKED_PREFIXES = ['.husky/', 'packages/contracts/src/core/', 'apps/desktop/src/security/'];

function isCoreLocked(relPath) {
  const norm = relPath.replace(/\\/g, '/');
  if (LOCKED_EXACT.has(norm)) return true;
  if (norm.endsWith('.security.test.ts')) return true;
  return LOCKED_PREFIXES.some((prefix) => norm.startsWith(prefix));
}

function sh(cmd, extraEnv = {}, inputText = undefined) {
  const started = Date.now();
  const res = spawnSync(cmd, {
    cwd: ROOT,
    shell: true,
    encoding: 'utf8',
    input: inputText,
    maxBuffer: 16 * 1024 * 1024,
    env: { ...process.env, ...extraEnv },
  });
  return {
    code: res.status ?? 1,
    stdout: res.stdout ?? '',
    stderr: res.stderr ?? '',
    output: `${res.stdout ?? ''}\n${res.stderr ?? ''}`.trim(),
    durationMs: Date.now() - started,
  };
}

function getChangedFiles() {
  const diff = sh('git status --porcelain');
  if (diff.code !== 0 || !diff.stdout.trim()) return [];
  const files = new Set();
  for (const rawLine of diff.stdout.replace(/\r\n/g, '\n').split('\n')) {
    if (rawLine.length < 4) continue;
    const entry = rawLine.slice(3).trim();
    const actual = entry.includes(' -> ') ? entry.split(' -> ').pop() : entry;
    if (actual) files.add(actual.replace(/^"|"$/g, '').replace(/\\/g, '/'));
  }
  return [...files].sort();
}

function countCodeLines(relPath) {
  const abs = path.join(ROOT, relPath);
  if (!fs.existsSync(abs) || !/\.(ts|tsx|mjs)$/.test(relPath)) return null;
  const lines = fs.readFileSync(abs, 'utf8').replace(/\r\n/g, '\n').split('\n');
  return lines.filter((l) => {
    const t = l.trim();
    return t.length > 0 && !t.startsWith('//') && !t.startsWith('*') && !t.startsWith('/*');
  }).length;
}

function readState() {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  if (!fs.existsSync(STATE_FILE)) return { strikes: 0, history: [] };
  try {
    return JSON.parse(fs.readFileSync(STATE_FILE, 'utf8'));
  } catch {
    return { strikes: 0, history: [] };
  }
}

function writeState(state) {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  fs.writeFileSync(STATE_FILE, JSON.stringify(state, null, 2), 'utf8');
}

function tailRecentErrors() {
  const candidates = [
    path.join(ROOT, 'apps/server/data/logs/dev.jsonl'),
    path.join(ARTIFACTS, 'e2e-data/logs/dev.jsonl'),
  ];
  const errors = [];
  for (const file of candidates) {
    if (!fs.existsSync(file)) continue;
    const lines = fs.readFileSync(file, 'utf8').trim().split('\n').slice(-40);
    for (const line of lines) {
      try {
        const obj = JSON.parse(line);
        if (obj.level === 'error') errors.push(obj);
      } catch {
        // skip malformed line
      }
    }
  }
  return errors.slice(-8);
}

function parseArg(args, flag) {
  const idx = args.indexOf(flag);
  return idx >= 0 && idx + 1 < args.length ? args[idx + 1] : null;
}

function writeHandoverReport(state, reason, recentErrors) {
  const historyMd = state.history
    .map((h, i) => `  ${i + 1}. [${h.step}] 耗时 ${h.durationMs}ms → ${h.summary}`)
    .join('\n');
  const errMd = recentErrors.length
    ? recentErrors.map((e) => `  - turnId=${e.turnId ?? 'n/a'} code=${e.code ?? 'n/a'} msg=${e.message}`).join('\n')
    : '  - 无 dev.jsonl 错误记录';
  const md = `# 触发熔断 · 人工接管诊断报告

- **触发原因**：${reason}（连续失败次数：${state.strikes}/${MAX_STRIKES}）
- **复现命令**：\`pnpm harness:check\`
- **最近现场错误日志（dev.jsonl）**：
${errMd}
- **已尝试的自愈失败记录**：
${historyMd}
- **解除熔断方式**：人工拍板修正后执行 \`pnpm harness:reset\` 重置计数器。
`;
  fs.writeFileSync(HANDOVER_FILE, md, 'utf8');
}

function runCheck(args) {
  fs.mkdirSync(ARTIFACTS, { recursive: true });
  const allowCoreRfc = parseArg(args, '--allow-core');
  const forceUi = args.includes('--ui');
  const state = readState();

  if (state.strikes >= MAX_STRIKES) {
    console.error(`🛑 [CIRCUIT BREAKER] 已达连续 ${state.strikes} 次失败上限，拒绝继续盲试！`);
    console.error(`   请阅读 ${HANDOVER_FILE}，由人工介入后运行 pnpm harness:reset`);
    return 42;
  }

  const changed = getChangedFiles();
  const touchedLocked = changed.filter(isCoreLocked);
  if (touchedLocked.length > 0 && !allowCoreRfc) {
    const msg = `ERR_HARNESS_CORE_LOCKED: 未经 RFC 授权修改了核心死锁区文件: ${touchedLocked.join(', ')}`;
    console.error(`❌ ${msg}`);
    console.error('   请立即回滚死锁区改动并按模板 2 提交 RFC；获批后使用 --allow-core RFC-xxx 运行。');
    writeHandoverReport(state, msg, []);
    return 43;
  }

  const needUi =
    forceUi ||
    changed.some((f) => f.startsWith('apps/web/') || f.startsWith('packages/contracts/') || f.startsWith('e2e/'));

  const steps = [
    { name: 'pnpm verify', cmd: 'pnpm verify' },
    { name: 'web-build', cmd: 'pnpm --filter @app/web build' },
  ];
  if (needUi) {
    steps.push({ name: 'test:ui', cmd: 'pnpm test:ui' });
  }

  const results = [];
  for (const step of steps) {
    console.log(`▶ [harness] 执行 ${step.name} ...`);
    const res = sh(step.cmd);
    results.push({ name: step.name, ...res });
    if (res.code !== 0) {
      const recentErrors = tailRecentErrors();
      const snippet = res.output.split('\n').slice(-25).join('\n');
      state.strikes += 1;
      state.history.push({
        ts: new Date().toISOString(),
        step: step.name,
        durationMs: res.durationMs,
        summary: snippet.split('\n')[0] ?? 'command failed',
      });
      writeState(state);
      fs.writeFileSync(
        FAILURE_FILE,
        JSON.stringify({ step: step.name, strikes: state.strikes, snippet, recentErrors }, null, 2),
        'utf8',
      );
      console.error(`❌ [harness] ${step.name} 失败 (strike ${state.strikes}/${MAX_STRIKES}):\n${snippet}`);
      if (state.strikes >= MAX_STRIKES) {
        writeHandoverReport(state, `${step.name} 连续 ${MAX_STRIKES} 次未通过`, recentErrors);
        console.error(`🛑 已触发 3 次熔断！诊断报告已生成：${HANDOVER_FILE}`);
        return 42;
      }
      return 1;
    }
  }

  // All green -> reset strikes & generate Review Summary Card
  writeState({ strikes: 0, history: [] });
  if (fs.existsSync(FAILURE_FILE)) fs.unlinkSync(FAILURE_FILE);

  const fileRows = changed.map((f) => {
    const lines = countCodeLines(f);
    return `  - \`${f}\`${lines !== null ? ` (${lines} 行代码)` : ''}`;
  });
  const testFiles = changed.filter((f) => /\.(test|spec)\.(ts|tsx)$/.test(f));
  const touchCoreVal = touchedLocked.length > 0 ? `yes (${allowCoreRfc})` : 'no';
  const verifySummary = [
    'pnpm verify ✔',
    'web-build ✔',
    needUi ? 'test:ui ✔' : 'test:ui skip',
  ].join(' | ');

  const card = `## 审前自检摘要卡（建议审核档位：${touchedLocked.length > 0 ? 'L2 精审' : 'L1 30秒快审'}）
- **Touch-Core**：\`${touchCoreVal}\`
- **改动文件清单**（共 ${changed.length} 个文件）：
${fileRows.length > 0 ? fileRows.join('\n') : '  - (工作区无未提交改动)'}
- **新增/更新测试文件**：${testFiles.length > 0 ? testFiles.map((f) => `\`${f}\``).join(', ') : 'none'}
- **机器门禁真实结果**：${results.map((r) => `${r.name} ✔ (${r.durationMs}ms)`).join(' | ')}
- **视觉截图目录**：${needUi ? '`.artifacts/ui-check/` (4 张 Dark/Light × 双视口截图，0 Console/Page Error)' : '未涉及 UI 变更'}
- **建议规范 Commit Message**：
\`\`\`text
feat(<slice>): <一句话摘要>

Scope-Files: ${changed.slice(0, 3).join(', ') || 'none'}
Touch-Core: ${touchCoreVal}
Fix-Code: none
Test-Added: ${testFiles[0] ?? 'none'}
Verify: ${verifySummary}
\`\`\`
`;
  fs.writeFileSync(REVIEW_CARD_FILE, card, 'utf8');
  console.log(`✅ [harness] 全部门禁绿灯！审前自检摘要卡已生成：${REVIEW_CARD_FILE}`);
  return 0;
}

function runAutopilot(args) {
  const specPath = parseArg(args, '--spec');
  const allowCoreRfc = parseArg(args, '--allow-core');
  const dryRun = args.includes('--dry-run');
  if (!specPath || !fs.existsSync(path.join(ROOT, specPath))) {
    console.error('❌ 用法: pnpm harness:autopilot -- --spec specs/S02-sidebar-modes.md');
    return 1;
  }

  const builderCmd = process.env.CODEX_BUILDER_CMD ?? 'codex exec --full-auto -';
  const reviewerCmd = process.env.CODEX_REVIEWER_CMD ?? 'codex exec --sandbox read-only -';
  const checkArgs = allowCoreRfc ? ['--allow-core', allowCoreRfc] : [];

  const initialPrompt = [
    `请先阅读 AGENTS.md 与 ${specPath}（若涉及 UI 必读 docs/design/chatgpt-tokens.md）。`,
    '严格在允许的切片自治区内完成代码与隔离单测，不得硬编码色值或超过 300 行。',
    '编码完成后无需自行 git commit，交由外层编排器统一执行机器门禁。',
  ].join('\n');

  if (dryRun) {
    console.log('[dry-run] Builder 命令:', builderCmd);
    console.log('[dry-run] Reviewer 命令:', reviewerCmd);
    console.log('[dry-run] 初始 Prompt:\n', initialPrompt);
    return 0;
  }

  console.log(`🚀 [autopilot] 启动切片构建: ${specPath}`);
  sh(builderCmd, {}, initialPrompt);

  for (let round = 1; round <= MAX_STRIKES; round += 1) {
    const checkCode = runCheck(checkArgs);
    if (checkCode === 0) break;
    if (checkCode === 42 || checkCode === 43) return checkCode;

    const failureContext = fs.existsSync(FAILURE_FILE)
      ? fs.readFileSync(FAILURE_FILE, 'utf8')
      : '门禁未通过';
    console.log(`🔧 [autopilot] 启动第 ${round}/${MAX_STRIKES} 轮自愈修复 ...`);
    const healPrompt = [
      `外层机器门禁未通过（第 ${round}/${MAX_STRIKES} 次），请根据以下精确报错与 dev.jsonl 现场记录打最小补丁修复（严禁删测试、加 any 或 @ts-ignore）：`,
      failureContext,
    ].join('\n\n');
    sh(builderCmd, {}, healPrompt);
    if (round === MAX_STRIKES) {
      const finalCode = runCheck(checkArgs);
      if (finalCode !== 0) return finalCode;
    }
  }

  // Fresh-context Blind Reviewer pass
  console.log('🕵️ [autopilot] 启动独立无上下文 Blind Reviewer 对抗审查 ...');
  const blindPrompt = [
    `你是独立 Blind Reviewer。请只阅读当前工作区的 git diff、AGENTS.md、${specPath} 与 docs/design/chatgpt-tokens.md。`,
    '核查：1) 越界改动死锁区或跨切片导入；2) 硬编码 #hex/rgb 色值或超 300 行；3) 空壳假单测；4) 漏判并发/中断异常。',
    '若全部合规，仅输出一行 LGTM；若有阻塞硬伤，仅列出精确到文件与行号的修改清单。',
  ].join('\n');
  const reviewRes = sh(reviewerCmd, {}, blindPrompt);
  const verdict = reviewRes.stdout.trim();

  if (reviewRes.code === 0 && verdict && !/^LGTM\b/i.test(verdict)) {
    console.log('🔄 [autopilot] 盲审发现可优化硬伤，执行 1 轮定向收敛修复 ...');
    sh(
      builderCmd,
      {},
      `独立盲审指出了以下阻塞问题，请仅针对这些条目打最小补丁修复：\n\n${verdict}`,
    );
    const postReviewCode = runCheck(checkArgs);
    if (postReviewCode !== 0) return postReviewCode;
  }

  console.log(`🎉 [autopilot] 切片 ${specPath} 已通过机器门禁 + 独立盲审！请查看 ${REVIEW_CARD_FILE} 进行 30 秒快审提交。`);
  return 0;
}

function runBisect(args) {
  const testFile = parseArg(args, '--test');
  const goodSha = parseArg(args, '--good');
  if (!testFile || !goodSha) {
    console.error('❌ 用法: pnpm harness:bisect -- --test <vitest测试路径> --good <已知正常CommitSHA>');
    return 1;
  }
  console.log(`🔍 [bisect] 自动二分定位引入回归的提交 (${goodSha}..HEAD) ...`);
  sh(`git bisect start HEAD ${goodSha}`);
  const res = sh(`git bisect run pnpm exec vitest run ${testFile}`);
  console.log(res.output);
  sh('git bisect reset');
  return res.code;
}

const [subcmd = 'check', ...rest] = process.argv.slice(2);
if (subcmd === 'reset') {
  writeState({ strikes: 0, history: [] });
  console.log('✅ [harness] 已重置 3 次熔断计数器。');
  process.exit(0);
} else if (subcmd === 'check') {
  process.exit(runCheck(rest));
} else if (subcmd === 'autopilot') {
  process.exit(runAutopilot(rest));
} else if (subcmd === 'bisect') {
  process.exit(runBisect(rest));
} else {
  console.error(`未知子命令: ${subcmd}（支持: check | autopilot | bisect | reset）`);
  process.exit(1);
}
