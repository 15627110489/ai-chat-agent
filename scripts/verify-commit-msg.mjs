#!/usr/bin/env node
import fs from 'node:fs';

const msgFile = process.argv[2];
if (!msgFile || !fs.existsSync(msgFile)) {
  console.error('[commit-msg] 未找到提交信息文件');
  process.exit(1);
}

const raw = fs.readFileSync(msgFile, 'utf8').replace(/\r\n/g, '\n').trim();
const lines = raw
  .split('\n')
  .filter((line) => !line.startsWith('#'));
const firstLine = (lines[0] ?? '').trim();

if (/^(Merge |Revert )/.test(firstLine)) {
  process.exit(0);
}

const headerRe = /^(feat|fix|ui|refactor|test|chore)\(([a-z0-9_-]+)\):\s+(.{3,72})$/;
const headerMatch = firstLine.match(headerRe);
if (!headerMatch) {
  console.error(`❌ Commit 首行格式不合规: "${firstLine}"`);
  console.error('   要求格式: <type>(<slice>): <3-72字摘要>');
  console.error('   允许 type: feat | fix | ui | refactor | test | chore');
  process.exit(1);
}

const commitType = headerMatch[1];
const requiredTrailers = ['Scope-Files', 'Touch-Core', 'Fix-Code', 'Test-Added', 'Verify'];
const trailers = new Map();

for (const line of lines.slice(1)) {
  const m = line.match(/^([A-Za-z-]+):\s+(.+)$/);
  if (m) {
    trailers.set(m[1], m[2].trim());
  }
}

const missing = requiredTrailers.filter((key) => !trailers.get(key));
if (missing.length > 0) {
  console.error(`❌ Commit 缺少必填 Trailer 字段: ${missing.join(', ')}`);
  console.error('   必填模板:\n   Scope-Files: ...\n   Touch-Core: no | yes (RFC-xxx)\n   Fix-Code: ...\n   Test-Added: ...\n   Verify: ...');
  process.exit(1);
}

const touchCore = trailers.get('Touch-Core') ?? '';
if (!/^(no|yes \(RFC-[A-Za-z0-9_-]+\))$/.test(touchCore)) {
  console.error(`❌ Touch-Core 值不合规: "${touchCore}"（仅允许 "no" 或 "yes (RFC-编号)"）`);
  process.exit(1);
}

if (commitType === 'fix') {
  if (/^none$/i.test(trailers.get('Fix-Code') ?? '')) {
    console.error('❌ fix 类型提交的 Fix-Code 不能为 none，必须填写 ERR_* 错误码或 Bug 编号');
    process.exit(1);
  }
  if (/^none$/i.test(trailers.get('Test-Added') ?? '')) {
    console.error('❌ fix 类型提交的 Test-Added 不能为 none，必须附带必败防回归测试路径');
    process.exit(1);
  }
}

process.exit(0);
