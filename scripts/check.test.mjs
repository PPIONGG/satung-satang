import assert from 'node:assert/strict';
import { test } from 'node:test';
import { runSteps, stepsFor, summaryLine } from './check.mjs';

const passing = () => ({ status: 0, output: 'fine\n' });

test('runs typecheck, lint, tests and the condition check, and leaves the browser tests out unless asked', () => {
  assert.deepEqual(
    stepsFor([]),
    ['typecheck', 'lint', 'test', 'check:conditions'],
  );
  assert.deepEqual(
    stepsFor(['--e2e']),
    ['typecheck', 'lint', 'test', 'check:conditions', 'test:e2e'],
  );
});

test('refuses an option it does not know, so a typo is not read as a pass', () => {
  assert.throws(() => stepsFor(['--e2']), /--e2/);
});

test('passes when every step passes, with one line for each', async () => {
  const lines = [];
  const steps = ['typecheck', 'lint'];

  const result = await runSteps(steps, { run: passing, print: (line) => lines.push(line), now: () => 0 });

  assert.equal(result, 0);
  assert.deepEqual(lines, ['ผ่าน typecheck (0 วินาที)', 'ผ่าน lint (0 วินาที)', 'ผ่านครบทั้ง 2 ขั้น']);
});

test('stops at the first step that fails, shows what it printed, and does not report a pass', async () => {
  const lines = [];
  const ran = [];
  const steps = ['typecheck', 'lint', 'test'];
  const run = (step) => {
    ran.push(step);
    return step === 'lint' ? { status: 1, output: 'web lint: 3:1 error\n' } : passing();
  };

  const result = await runSteps(steps, { run, print: (line) => lines.push(line), now: () => 0 });

  assert.equal(result, 1);
  assert.deepEqual(ran, ['typecheck', 'lint']);
  assert.deepEqual(lines, ['ผ่าน typecheck (0 วินาที)', 'ไม่ผ่าน lint (0 วินาที)', 'web lint: 3:1 error', 'หยุดที่ lint ยังไม่ได้รัน: test']);
});

test('shows only the end of a long failure, where the error is', async () => {
  const lines = [];
  const output = Array.from({ length: 200 }, (_, index) => `line ${index + 1}`).join('\n');

  await runSteps(['test'], { run: () => ({ status: 1, output }), print: (line) => lines.push(line), now: () => 0 });

  assert.equal(lines.length, 82);
  assert.equal(lines[1], 'line 121');
  assert.equal(lines[80], 'line 200');
  assert.equal(lines[81], 'หยุดที่ test');
});

test('counts a step that was stopped by a signal as failed', async () => {
  const lines = [];

  const result = await runSteps(['test'], { run: () => ({ status: null, output: '' }), print: (line) => lines.push(line), now: () => 0 });

  assert.equal(result, 1);
  assert.equal(lines[0], 'ไม่ผ่าน test (0 วินาที)');
});

test('says how long a step took in whole seconds', () => {
  assert.equal(summaryLine('test', true, 12_400), 'ผ่าน test (12 วินาที)');
  assert.equal(summaryLine('test', false, 600), 'ไม่ผ่าน test (1 วินาที)');
});
