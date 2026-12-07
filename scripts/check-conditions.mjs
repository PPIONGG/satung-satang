import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { conditionMutationsOf, describePoint, runnerOf, tryEach } from './try-without.mjs';

const LIB = 'web/src/lib/';
const EXPLAINED_FILE = 'scripts/conditions-without-tests.json';
const LINE_PREFIX = /^บรรทัด \d+: /;

export function testOf(file) {
  return file.replace(/\.ts$/, '.test.ts');
}

export function libFilesToCheck(changedPaths, exists = existsSync) {
  return [...new Set(changedPaths)]
    .filter((path) => path.startsWith(LIB) && path.endsWith('.ts') && !path.endsWith('.test.ts'))
    .filter((path) => exists(path) && exists(testOf(path)))
    .sort();
}

export function changeOf(point) {
  return describePoint(point).replace(LINE_PREFIX, '');
}

export function judge(unguardedChanges, explained) {
  const explainedChanges = explained.map((entry) => entry.change);
  return {
    unexplained: unguardedChanges.filter((change) => !explainedChanges.includes(change)),
    stale: explainedChanges.filter((change) => !unguardedChanges.includes(change)),
  };
}

function changedPaths(base) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
  return [...git('diff', '--name-only', `${base}...HEAD`), ...git('diff', '--name-only', 'HEAD')];
}

function explainedOf(file) {
  const all = existsSync(EXPLAINED_FILE) ? JSON.parse(readFileSync(EXPLAINED_FILE, 'utf8')) : {};
  return all[file] ?? [];
}

async function unguardedChangesOf(file) {
  if (conditionMutationsOf(readFileSync(file, 'utf8'), file).length === 0) return [];
  const test = testOf(file).replace(/^web\//, '');
  const result = await tryEach({ file, run: runnerOf(['pnpm', '--filter', 'web', 'exec', 'vitest', 'run', test]) });
  if (!result.results) throw new Error(`${file}: ${result.message}`);
  return result.results.filter((point) => point.caught === 'passed').map(changeOf);
}

async function main([base = 'origin/main']) {
  const files = libFilesToCheck(changedPaths(base));
  if (files.length === 0) {
    console.log(`ไม่มีไฟล์ใน ${LIB} ที่เปลี่ยนจาก ${base}`);
    return 0;
  }
  let failed = false;
  for (const file of files) {
    const { unexplained, stale } = judge(await unguardedChangesOf(file), explainedOf(file));
    if (unexplained.length === 0 && stale.length === 0) {
      console.log(`${file}: มีเทสต์คุมหรือมีคำอธิบายครบ`);
      continue;
    }
    failed = true;
    if (unexplained.length > 0) {
      console.log(`${file}: เปลี่ยนแล้วเทสต์ยังผ่าน และไม่มีคำอธิบายใน ${EXPLAINED_FILE}:`);
      unexplained.forEach((change) => console.log(`  ${change}`));
    }
    if (stale.length > 0) {
      console.log(`${file}: คำอธิบายใน ${EXPLAINED_FILE} ที่ไม่ตรงกับจุดใดแล้ว ให้ลบออก:`);
      stale.forEach((change) => console.log(`  ${change}`));
    }
  }
  return failed ? 1 : 0;
}

if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
