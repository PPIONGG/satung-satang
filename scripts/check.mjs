import { spawn } from 'node:child_process';
import { realpathSync } from 'node:fs';
import { performance } from 'node:perf_hooks';
import { fileURLToPath } from 'node:url';

const ALWAYS = ['typecheck', 'lint', 'test', 'check:conditions'];
const ON_REQUEST = { '--e2e': 'test:e2e' };
const LINES_SHOWN_ON_FAILURE = 80;

export function stepsFor(options) {
  const unknown = options.filter((option) => !(option in ON_REQUEST));
  if (unknown.length > 0) throw new Error(`ไม่รู้จักตัวเลือก ${unknown.join(' ')} ใช้ได้: ${Object.keys(ON_REQUEST).join(' ')}`);
  return [...ALWAYS, ...options.map((option) => ON_REQUEST[option])];
}

export function summaryLine(step, passed, tookMs) {
  return `${passed ? 'ผ่าน' : 'ไม่ผ่าน'} ${step} (${Math.round(tookMs / 1000)} วินาที)`;
}

function lastLinesOf(output) {
  return output.trimEnd().split('\n').slice(-LINES_SHOWN_ON_FAILURE);
}

export async function runSteps(steps, { run, print, now }) {
  for (const [index, step] of steps.entries()) {
    const started = now();
    const { status, output } = await run(step);
    const passed = status === 0;
    print(summaryLine(step, passed, now() - started));
    if (passed) continue;
    lastLinesOf(output).forEach(print);
    const notRun = steps.slice(index + 1);
    print(notRun.length > 0 ? `หยุดที่ ${step} ยังไม่ได้รัน: ${notRun.join(', ')}` : `หยุดที่ ${step}`);
    return 1;
  }
  print(`ผ่านครบทั้ง ${steps.length} ขั้น`);
  return 0;
}

function runWithPnpm(step) {
  return new Promise((resolve) => {
    const child = spawn('pnpm', [step], { stdio: ['ignore', 'pipe', 'pipe'] });
    const chunks = [];
    child.stdout.on('data', (chunk) => chunks.push(chunk));
    child.stderr.on('data', (chunk) => chunks.push(chunk));
    child.on('error', (error) => resolve({ status: null, output: error.message }));
    child.on('close', (status) => resolve({ status, output: Buffer.concat(chunks).toString('utf8') }));
  });
}

if (realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    process.exitCode = await runSteps(stepsFor(process.argv.slice(2)), { run: runWithPnpm, print: (line) => console.log(line), now: () => performance.now() });
  } catch (error) {
    console.error(error.message);
    process.exitCode = 2;
  }
}
