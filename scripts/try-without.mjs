import { spawn } from 'node:child_process';
import { existsSync, readFileSync, realpathSync, rmSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';
import { dirname, join, relative, resolve } from 'node:path';
import { enterWorkingCopy, pathInside, repoRootOf } from './working-copy.mjs';

const USAGE = [
  'ใช้: node scripts/try-without.mjs [--in-place] <ไฟล์> <ข้อความที่จะเปลี่ยน> <ข้อความแทน> -- <คำสั่งรันเทสต์...>',
  '  หรือ: node scripts/try-without.mjs [--in-place] --each <ไฟล์> -- <คำสั่งรันเทสต์...>',
  'ไฟล์ที่อยู่ใน git repo ถูกลองบนสำเนาชั่วคราวของ repo ไฟล์จริงไม่ถูกแตะ ใส่ --in-place เพื่อแก้ไฟล์จริงระหว่างรัน',
  'exit code: 0 = มีเทสต์คุม, 1 = ไม่มีเทสต์คุม, 2 = รันไม่ได้หรือถูกปฏิเสธ',
].join('\n');

function loadTypescript() {
  try {
    return createRequire(new URL('../api/package.json', import.meta.url))('typescript');
  } catch {
    return null;
  }
}

const ts = loadTypescript();
const kind = ts?.SyntaxKind ?? {};

const IN_OWN_GROUP = process.platform !== 'win32';
const GRACE_MS = 2000;
const running = new Set();
const swaps = new Set();
let stopping = false;

export function backupOf(file) {
  return `${file}.try-without-backup`;
}

export function originalCopyOf(file) {
  return `${file}.try-without-original`;
}

function occurrencesOf(text, find) {
  return find === '' ? 0 : text.split(find).length - 1;
}

function refused(message, output) {
  return { outcome: 'refused', message, output };
}

function untouched(message) {
  return { ...refused(message), fileState: 'untouched' };
}

function contentOf(file) {
  return existsSync(file) ? readFileSync(file, 'utf8') : null;
}

function stillRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function stateOf(file) {
  try {
    return JSON.parse(readFileSync(backupOf(file), 'utf8'));
  } catch {
    return null;
  }
}

function startingPoint(file) {
  if (!existsSync(file)) return untouched(`ไม่เจอไฟล์ ${file}`);
  if (existsSync(originalCopyOf(file))) {
    return untouched(
      `มีไฟล์ก่อนลองค้างอยู่ที่ ${originalCopyOf(file)} จากรอบที่ไฟล์ถูกแก้ระหว่างรัน ${file} อาจยังมีส่วนที่ถูกเปลี่ยนค้าง รวมสองไฟล์ให้เรียบร้อยแล้วลบ ${originalCopyOf(file)} ก่อนรันใหม่`,
    );
  }
  if (!existsSync(backupOf(file))) return { original: readFileSync(file, 'utf8') };
  const state = stateOf(file);
  if (!state) return untouched(`อ่านไฟล์สำรอง ${backupOf(file)} ไม่ได้ ตรวจแล้วลบเองก่อนรันใหม่`);
  if (stillRunning(state.pid)) return untouched(`มีอีกรันกำลังลองไฟล์ ${file} อยู่ (process ${state.pid})`);
  if (contentOf(file) === state.written) {
    writeFileSync(file, state.original);
    rmSync(backupOf(file));
    return { original: state.original };
  }
  writeFileSync(originalCopyOf(file), state.original);
  rmSync(backupOf(file));
  return { ...refused(`ไฟล์ ${file} ถูกแก้หลังรอบก่อนหยุดกลางทาง`), fileState: 'kept' };
}

function claim(file, original) {
  let written = original;
  let finished;
  const save = (flag) => writeFileSync(backupOf(file), JSON.stringify({ pid: process.pid, original, written }), { flag });
  const asLeft = () => contentOf(file) === written;
  try {
    save('wx');
  } catch {
    return null;
  }
  return {
    write(text) {
      if (finished || !asLeft()) return false;
      written = text;
      save('w');
      writeFileSync(file, text);
      return true;
    },
    restore() {
      if (finished) return finished;
      if (asLeft()) finished = 'restored';
      else finished = written === original ? 'untouched' : 'kept';
      if (finished === 'restored') writeFileSync(file, original);
      if (finished === 'kept') writeFileSync(originalCopyOf(file), original);
      rmSync(backupOf(file), { force: true });
      return finished;
    },
  };
}

function editedMeanwhile(file) {
  return refused(`หยุดกลางทาง เพราะไฟล์ ${file} ถูกแก้หรือหายไประหว่างรัน`);
}

const SHORTEST_TIME_LIMIT_MS = 10_000;
const TIME_LIMIT_PER_FIRST_RUN = 5;

function brokenRun(result) {
  if (result.error) return `รันคำสั่งเทสต์ไม่ได้: ${result.error.message}`;
  if (result.signal) return `คำสั่งเทสต์ถูกหยุดด้วย ${result.signal}`;
  return null;
}

async function variantRuns({ swap, file, variants, run, timeoutMs, changedOutput, onChange }) {
  const caught = [];
  for (const [index, variant] of variants.entries()) {
    if (!swap.write(variant)) return editedMeanwhile(file);
    onChange(index);
    const after = await run({ timeoutMs, output: changedOutput });
    if (after.timedOut) {
      caught.push('timed out');
      continue;
    }
    const afterBroken = brokenRun(after);
    if (afterBroken) return refused(afterBroken);
    caught.push(after.status === 0 ? 'passed' : 'failed');
  }
  return { outcome: 'ran', caught };
}

async function firstThenVariants({ swap, file, variants, run, now, outputs, onChange }) {
  const started = now();
  const before = await run({ output: outputs.first });
  const timeoutMs = Math.max(SHORTEST_TIME_LIMIT_MS, Math.ceil(TIME_LIMIT_PER_FIRST_RUN * (now() - started)));
  const beforeBroken = brokenRun(before);
  if (beforeBroken) return refused(beforeBroken, before.output);
  if (before.status !== 0) return refused('เทสต์ล้มอยู่แล้วก่อนเปลี่ยนอะไร จึงบอกไม่ได้ว่ามีเทสต์คุมเงื่อนไขนี้', before.output);
  return variantRuns({ swap, file, variants, run, timeoutMs, changedOutput: outputs.changed, onChange });
}

async function runEachVariant({ file, original, variants, run, now, outputs, onChange = () => {} }) {
  const swap = claim(file, original);
  if (!swap) return untouched(`มีอีกรันกำลังลองไฟล์ ${file} อยู่`);
  swaps.add(swap);
  let ran;
  let fileState = 'restored';
  try {
    ran = await firstThenVariants({ swap, file, variants, run, now, outputs, onChange });
  } finally {
    swaps.delete(swap);
    fileState = swap.restore();
  }
  return { ...(fileState === 'restored' ? ran : editedMeanwhile(file)), fileState };
}

const clock = () => performance.now();

export async function tryWithout({ file, find, replace, run, now = clock }) {
  const start = startingPoint(file);
  if (start.outcome) return start;
  const { original } = start;
  if (replace === find) return refused('ข้อความแทนเหมือนข้อความเดิม ไม่มีอะไรเปลี่ยน');
  const found = occurrencesOf(original, find);
  if (found !== 1) return refused(`เจอข้อความที่จะเปลี่ยน ${found} ครั้งใน ${file} ต้องเจอครั้งเดียวพอดี`);

  const variants = [original.replace(find, () => replace)];
  const ran = await runEachVariant({ file, original, variants, run, now, outputs: { first: 'inherit', changed: 'inherit' } });
  if (ran.outcome !== 'ran') return ran;
  return {
    failed: { outcome: 'guarded', message: 'เทสต์ล้มเมื่อเปลี่ยนเงื่อนไขนี้ มีเทสต์คุมแล้ว' },
    'timed out': { outcome: 'guarded', message: 'เทสต์ค้างจนหมดเวลาเมื่อเปลี่ยนเงื่อนไขนี้ นับว่ามีเทสต์คุมแล้ว' },
    passed: { outcome: 'unguarded', message: 'เทสต์ยังผ่านเมื่อเปลี่ยนเงื่อนไขนี้ ยังไม่มีเทสต์คุมเงื่อนไขนี้' },
  }[ran.caught[0]];
}

const COMPARISONS = new Set([
  kind.EqualsEqualsEqualsToken,
  kind.ExclamationEqualsEqualsToken,
  kind.EqualsEqualsToken,
  kind.ExclamationEqualsToken,
  kind.LessThanToken,
  kind.LessThanEqualsToken,
  kind.GreaterThanToken,
  kind.GreaterThanEqualsToken,
]);

const MOVED_EDGE = new Map([
  [kind.LessThanToken, '<='],
  [kind.LessThanEqualsToken, '<'],
  [kind.GreaterThanToken, '>='],
  [kind.GreaterThanEqualsToken, '>'],
]);

const JOINS = new Set([kind.AmpersandAmpersandToken, kind.BarBarToken]);
const FALLBACKS = new Set([kind.BarBarToken, kind.QuestionQuestionToken]);
const CLAMPS = new Set(['max', 'min']);
const TRIMS = new Set(['trim', 'trimStart', 'trimEnd']);
const KEYWORD_VALUES = new Set([kind.NullKeyword, kind.TrueKeyword, kind.FalseKeyword, kind.ThisKeyword]);
const STANDS_ALONE = [
  (node) => KEYWORD_VALUES.has(node.kind),
  (node) => ts.isIdentifier(node),
  (node) => ts.isNumericLiteral(node),
  (node) => ts.isStringLiteral(node),
  (node) => ts.isPropertyAccessExpression(node),
  (node) => ts.isElementAccessExpression(node),
  (node) => ts.isCallExpression(node),
  (node) => ts.isParenthesizedExpression(node),
];

function testOf(node) {
  if (ts.isIfStatement(node) || ts.isWhileStatement(node) || ts.isDoStatement(node)) return node.expression;
  if (ts.isConditionalExpression(node)) return node.condition;
  if (ts.isForStatement(node)) return node.condition;
  if (ts.isBinaryExpression(node) && node.operatorToken.kind === kind.AmpersandAmpersandToken) return node.left;
  return undefined;
}

function withoutBrackets(node) {
  return ts.isParenthesizedExpression(node) ? withoutBrackets(node.expression) : node;
}

function isJoin(node) {
  return ts.isBinaryExpression(node) && JOINS.has(node.operatorToken.kind);
}

function isNegatedJoin(node) {
  return ts.isPrefixUnaryExpression(node) && node.operator === kind.ExclamationToken && isJoin(withoutBrackets(node.operand));
}

function partsOf(condition) {
  const inner = withoutBrackets(condition);
  if (isJoin(inner)) return [...partsOf(inner.left), ...partsOf(inner.right)];
  if (isNegatedJoin(inner)) return partsOf(inner.operand);
  return [inner];
}

function methodCalled(node) {
  return ts.isCallExpression(node) && ts.isPropertyAccessExpression(node.expression) ? node.expression : undefined;
}

export function conditionMutationsOf(sourceText, fileName) {
  const scriptKind = fileName.endsWith('.tsx') ? ts.ScriptKind.TSX : ts.ScriptKind.TS;
  const source = ts.createSourceFile(fileName, sourceText, ts.ScriptTarget.Latest, true, scriptKind);
  const mutations = [];
  const seen = new Set();
  const textOf = (node) => sourceText.slice(node.getStart(source), node.getEnd());
  const standalone = (node) => (STANDS_ALONE.some((is) => is(node)) ? textOf(node) : `(${textOf(node)})`);

  const add = (node, to) => {
    const start = node.getStart(source);
    const end = node.getEnd();
    const from = sourceText.slice(start, end);
    const key = `${start}:${end}:${to}`;
    if (to === from || seen.has(key)) return;
    seen.add(key);
    const line = source.getLineAndCharacterOfPosition(start).line + 1;
    mutations.push({ line, start, end, from, to });
  };
  const alwaysAndNever = (node) => {
    add(node, 'true');
    add(node, 'false');
  };

  const visit = (node) => {
    const test = testOf(node);
    if (test) {
      alwaysAndNever(test);
      partsOf(test).forEach(alwaysAndNever);
    }
    if (ts.isBinaryExpression(node) && COMPARISONS.has(node.operatorToken.kind)) {
      alwaysAndNever(node);
      const movedEdge = MOVED_EDGE.get(node.operatorToken.kind);
      if (movedEdge) {
        const operatorStart = node.operatorToken.getStart(source);
        add(node, sourceText.slice(node.getStart(source), operatorStart) + movedEdge + sourceText.slice(node.operatorToken.getEnd(), node.getEnd()));
      }
    }
    if (ts.isBinaryExpression(node) && FALLBACKS.has(node.operatorToken.kind)) {
      add(node, standalone(node.left));
      add(node, standalone(node.right));
    }
    const method = methodCalled(node);
    if (method && textOf(method.expression) === 'Math' && CLAMPS.has(method.name.text)) {
      for (const argument of node.arguments) {
        add(node, ts.isSpreadElement(argument) ? `${textOf(method)}(${textOf(argument)})` : standalone(argument));
      }
    }
    if (method && TRIMS.has(method.name.text)) add(node, standalone(method.expression));
    ts.forEachChild(node, visit);
  };
  visit(source);

  return mutations.sort((a, b) => a.start - b.start || b.end - a.end);
}

function shown(text) {
  return text.replace(/\s+/g, ' ');
}

export function describePoint({ line, from, to }) {
  return `บรรทัด ${line}: ${shown(from)} → ${shown(to)}`;
}

function listOf(points) {
  return points.map((point) => `  ${describePoint(point)}`);
}

export async function tryEach({ file, run, now = clock, onChange = () => {} }) {
  if (!ts) return untouched('โหลด TypeScript จาก api/node_modules ไม่ได้ ให้รัน pnpm install ก่อน');
  const start = startingPoint(file);
  if (start.outcome) return start;
  const { original } = start;
  const mutations = conditionMutationsOf(original, file);
  if (mutations.length === 0) return refused(`ไม่เจอเงื่อนไขใน ${file}`);

  const variants = mutations.map(({ start: from, end, to }) => original.slice(0, from) + to + original.slice(end));
  const ran = await runEachVariant({
    file,
    original,
    variants,
    run,
    now,
    outputs: { first: 'capture', changed: 'ignore' },
    onChange: (index) => onChange(mutations[index], index, mutations.length),
  });
  if (ran.outcome !== 'ran') return ran;

  const results = mutations.map((mutation, index) => ({ ...mutation, caught: ran.caught[index], guarded: ran.caught[index] !== 'passed' }));
  const unguarded = results.filter((result) => result.caught === 'passed');
  const timedOut = results.filter((result) => result.caught === 'timed out');
  const lines = [
    unguarded.length === 0
      ? `มีเทสต์คุมครบทั้ง ${results.length} จุด`
      : `ไม่มีเทสต์คุม ${unguarded.length} จาก ${results.length} จุด (เปลี่ยนแล้วเทสต์ยังผ่าน):`,
    ...listOf(unguarded),
  ];
  if (timedOut.length > 0) lines.push(`เทสต์ค้างจนหมดเวลา ${timedOut.length} จุด นับว่ามีเทสต์คุม:`, ...listOf(timedOut));
  return { outcome: unguarded.length === 0 ? 'guarded' : 'unguarded', message: lines.join('\n'), results, fileState: ran.fileState };
}

function signalTo(target, signal) {
  try {
    process.kill(target, signal);
  } catch {
    return;
  }
}

export function stopTree(child, inOwnGroup = IN_OWN_GROUP) {
  const target = inOwnGroup ? -child.pid : child.pid;
  signalTo(target, 'SIGTERM');
  setTimeout(() => signalTo(target, 'SIGKILL'), GRACE_MS).unref();
}

export function runnerOf(command, { inOwnGroup = IN_OWN_GROUP } = {}) {
  const oneLine = command.length === 1 && /\s/.test(command[0]);
  const [program, ...args] = command;
  return ({ timeoutMs, output = 'inherit' } = {}) =>
    new Promise((resolve) => {
      const sink = output === 'capture' ? 'pipe' : output;
      const child = spawn(program, args, { shell: oneLine, detached: inOwnGroup, stdio: ['ignore', sink, sink] });
      running.add(child);
      const chunks = [];
      child.stdout?.on('data', (chunk) => chunks.push(chunk));
      child.stderr?.on('data', (chunk) => chunks.push(chunk));
      let timedOut = false;
      const timer =
        timeoutMs === undefined
          ? undefined
          : setTimeout(() => {
              timedOut = true;
              stopTree(child, inOwnGroup);
            }, timeoutMs);
      const settle = (result) => {
        clearTimeout(timer);
        running.delete(child);
        resolve({ ...result, timedOut, output: Buffer.concat(chunks).toString('utf8') });
      };
      child.on('exit', () => stopTree(child, inOwnGroup));
      child.on('error', (error) => settle({ status: null, signal: null, error }));
      child.on('close', (status, signal) => settle({ status, signal }));
    });
}

const EXIT_CODE_OF = { guarded: 0, unguarded: 1, refused: 2 };

const FILE_NOTES = {
  restored: (file) => `ไฟล์ ${file} เหมือนก่อนรันแล้ว`,
  kept: (file) => `ไม่ได้เขียนทับไฟล์ ${file} ไฟล์ก่อนลองเก็บไว้ที่ ${originalCopyOf(file)}`,
  untouched: () => null,
};

function printFileNote(file, fileState) {
  const note = FILE_NOTES[fileState ?? 'restored'](file);
  if (note) console.log(note);
}

const IN_PLACE = '--in-place';

export function parsed(argv) {
  const inPlace = argv[0] === IN_PLACE;
  const words = inPlace ? argv.slice(1) : argv;
  const separator = words.indexOf('--');
  const command = words.slice(separator + 1);
  if (separator < 0 || command.length === 0) return null;
  const before = words.slice(0, separator);
  if (before.includes(IN_PLACE)) return null;
  if (before[0] === '--each' && before.length === 2) return { inPlace, each: true, file: before[1], command };
  if (before.length === 3 && !before.includes('--each')) return { inPlace, each: false, file: before[0], find: before[1], replace: before[2], command };
  return null;
}

function fileToChange(request) {
  const realFile = resolve(request.file);
  const root = request.inPlace ? null : repoRootOf(dirname(realFile));
  const insideRepo = root === null ? null : pathInside(root, realFile);
  if (insideRepo === null) return { file: request.file, leftOutOfCopy: false };
  const { copy } = enterWorkingCopy(root);
  const inCopy = join(copy, insideRepo);
  return { file: relative(process.cwd(), inCopy), leftOutOfCopy: existsSync(realFile) && !existsSync(inCopy) };
}

export const STOP_SIGNALS = ['SIGINT', 'SIGTERM', 'SIGHUP'];

export function stopRuns() {
  running.forEach((child) => stopTree(child));
}

export async function stopRunsAndWait() {
  stopRuns();
  const deadline = Date.now() + GRACE_MS;
  while (running.size > 0 && Date.now() < deadline) await new Promise((resolve) => setTimeout(resolve, 50));
}

async function stopAndReport(file, heading) {
  if (stopping) return;
  stopping = true;
  const fileState = [...swaps].map((swap) => swap.restore()).includes('kept') ? 'kept' : 'restored';
  stopRuns();
  console.log(`\n${heading}`);
  printFileNote(file, fileState);
  await stopRunsAndWait();
  process.exit(2);
}

async function main(argv) {
  const request = parsed(argv);
  if (!request) {
    console.error(USAGE);
    return 2;
  }
  let file = request.file;
  process.stdout.on('error', () => {});
  process.stderr.on('error', () => {});
  for (const signal of STOP_SIGNALS) process.on(signal, () => stopAndReport(file, `หยุดตามสัญญาณ ${signal}`));
  process.on('uncaughtException', (error) => stopAndReport(file, `หยุดเพราะเกิดข้อผิดพลาด: ${error.message}`));
  const target = fileToChange(request);
  if (target.leftOutOfCopy) {
    console.error(`git ไม่ได้ติดตามไฟล์ ${request.file} และ ignore ไว้ สำเนาของ repo จึงไม่มีไฟล์นี้ ใส่ ${IN_PLACE} เป็นคำแรกเพื่อลองกับไฟล์จริง`);
    return EXIT_CODE_OF.refused;
  }
  file = target.file;
  const run = runnerOf(request.command);
  const result = request.each
    ? await tryEach({
        file,
        run,
        onChange: (point, index, total) => process.stderr.write(`${index + 1}/${total} ${describePoint(point)}\n`),
      })
    : await tryWithout({ file, find: request.find, replace: request.replace, run });
  if (stopping) return EXIT_CODE_OF.refused;
  if (result.output) process.stderr.write(result.output);
  console.log(`\n${result.message}`);
  printFileNote(file, result.fileState);
  return EXIT_CODE_OF[result.outcome];
}

if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  process.exitCode = await main(process.argv.slice(2));
}
