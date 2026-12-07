import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, realpathSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { conditionMutationsOf, describePoint, runnerOf, STOP_SIGNALS, stopRunsAndWait, tryEach } from './try-without.mjs';
import { enterWorkingCopy, repoRootOf } from './working-copy.mjs';

const LIB = 'web/src/lib/';
const API = 'api/src/';
const EXPLAINED_FILE = 'scripts/conditions-without-tests.json';
const API_TESTS_FILE = 'scripts/api-condition-tests.json';
const STOPPED = 2;
const STOP_AT_FIRST_FAILURE = ['--bail', '1'];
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

export function apiFilesToCheck(changedPaths, exists = existsSync) {
  return [...new Set(changedPaths)].filter((path) => path.startsWith(API) && path.endsWith('.ts') && exists(path)).sort();
}

export function testCommandOf(file, apiTests) {
  if (file.startsWith(LIB)) return ['pnpm', '--filter', 'web', 'exec', 'vitest', 'run', ...STOP_AT_FIRST_FAILURE, testOf(file).replace(/^web\//, '')];
  const tests = apiTests[file] ?? [];
  return tests.length === 0 ? null : ['pnpm', '--filter', 'api', 'exec', 'vitest', 'run', ...STOP_AT_FIRST_FAILURE, ...tests];
}

export function changeOf(point) {
  return describePoint(point).replace(LINE_PREFIX, '');
}

export function judge({ unguarded, tried }, explained) {
  const explainedChanges = explained.map((entry) => entry.change);
  const stillFits = (entry) => (entry.sometimes ? tried.includes(entry.change) : unguarded.includes(entry.change));
  return {
    unexplained: unguarded.filter((change) => !explainedChanges.includes(change)),
    stale: explained.filter((entry) => !stillFits(entry)).map((entry) => entry.change),
  };
}

function changedPaths(base) {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8' }).split('\n').filter(Boolean);
  return [...git('diff', '--name-only', `${base}...HEAD`), ...git('diff', '--name-only', 'HEAD')];
}

function jsonOf(file) {
  return existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
}

function explainedOf(file) {
  return jsonOf(EXPLAINED_FILE)[file] ?? [];
}

async function changesOf(file) {
  if (conditionMutationsOf(readFileSync(file, 'utf8'), file).length === 0) return { tests: 'not needed', unguarded: [], tried: [] };
  const command = testCommandOf(file, jsonOf(API_TESTS_FILE));
  if (!command) return { tests: 'not listed' };
  const result = await tryEach({ file, run: runnerOf(command) });
  if (!result.results) throw new Error(`${file}: ${result.message}`);
  return {
    tests: 'ran',
    unguarded: result.results.filter((point) => point.caught === 'passed').map(changeOf),
    tried: result.results.map(changeOf),
  };
}

function stopOnSignal() {
  for (const signal of STOP_SIGNALS) {
    process.on(signal, async () => {
      await stopRunsAndWait();
      process.exit(STOPPED);
    });
  }
}

async function main([base = 'origin/main']) {
  const changed = changedPaths(base);
  const files = [...libFilesToCheck(changed), ...apiFilesToCheck(changed)];
  if (files.length === 0) {
    console.log(`ไม่มีไฟล์ใน ${LIB} หรือ ${API} ที่เปลี่ยนจาก ${base}`);
    return 0;
  }
  stopOnSignal();
  enterWorkingCopy(repoRootOf(process.cwd()));
  let failed = false;
  for (const file of files) {
    const changes = await changesOf(file);
    if (changes.tests === 'not listed') {
      failed = true;
      console.log(`${file}: มีเงื่อนไข แต่ยังไม่ได้บอกว่าเทสต์ไฟล์ไหนคุม เพิ่มรายการเทสต์ของไฟล์นี้ใน ${API_TESTS_FILE}`);
      continue;
    }
    const { unexplained, stale } = judge(changes, explainedOf(file));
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
