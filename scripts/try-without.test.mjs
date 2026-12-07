import assert from 'node:assert/strict';
import { spawn, spawnSync } from 'node:child_process';
import { chmodSync, existsSync, mkdirSync, mkdtempSync, readFileSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { fileURLToPath } from 'node:url';
import { backupOf, conditionMutationsOf, originalCopyOf, parsed, runnerOf, stopRunsAndWait, stopTree, tryEach, tryWithout } from './try-without.mjs';

const SCRIPT = fileURLToPath(new URL('./try-without.mjs', import.meta.url));
const WORKING_COPY = fileURLToPath(new URL('./working-copy.mjs', import.meta.url));

const SOURCE = 'if (spent > budget) return over;\nreturn within;\n';
const PASSED = { status: 0 };
const FAILED = { status: 1 };
const TIMED_OUT = { status: null, signal: 'SIGKILL', timedOut: true };
const EDIT = '// edited by hand\n';

function tempDir() {
  return mkdtempSync(join(tmpdir(), 'try-without-'));
}

function sourceFile() {
  const file = join(tempDir(), 'rule.ts');
  writeFileSync(file, SOURCE);
  return file;
}

function runsInTurn(...results) {
  const seen = [];
  const options = [];
  return {
    seen,
    options,
    run: (file) => (runOptions) => {
      seen.push(readFileSync(file, 'utf8'));
      options.push(runOptions);
      return results[seen.length - 1];
    },
  };
}

function clockOf(...readings) {
  let next = 0;
  return () => readings[next++];
}

function stillRunning(pid) {
  try {
    process.kill(pid, 0);
    return true;
  } catch {
    return false;
  }
}

function deadPid() {
  return spawnSync('node', ['-e', '0']).pid;
}

function leftByACrashedRun(file, { pid = deadPid(), written }) {
  writeFileSync(backupOf(file), JSON.stringify({ pid, original: SOURCE, written }));
}

async function until(condition, timeoutMs = 10_000) {
  const deadline = Date.now() + timeoutMs;
  while (!condition()) {
    if (Date.now() > deadline) throw new Error('gave up waiting');
    await new Promise((resolve) => setTimeout(resolve, 25));
  }
}

describe('ลองถอดเงื่อนไขแล้วรันเทสต์', () => {
  it('says a test guards the condition when the tests pass as they are and fail without it, and puts the file back', async () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED);

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.deepEqual(runs.seen, [SOURCE, 'if (false) return over;\nreturn within;\n']);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('says nothing guards the condition when the tests still pass without it', async () => {
    const file = sourceFile();

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'true', run: runsInTurn(PASSED, PASSED).run(file) });

    assert.equal(result.outcome, 'unguarded');
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('refuses to judge when the tests already fail before anything is changed', async () => {
    const file = sourceFile();
    const runs = runsInTurn(FAILED);

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'refused');
    assert.equal(runs.seen.length, 1);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('says the test command could not start when it fails to start before anything is changed', async () => {
    const file = sourceFile();
    const runs = runsInTurn({ status: null, error: new Error('spawn pnpx ENOENT') });

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'refused');
    assert.match(result.message, /รันคำสั่งเทสต์ไม่ได้: spawn pnpx ENOENT/);
  });

  it('refuses empty text even in a file so short that splitting on it would count one', async () => {
    const file = sourceFile();
    writeFileSync(file, 'ab');
    const runs = runsInTurn(PASSED, FAILED);

    assert.equal((await tryWithout({ file, find: '', replace: 'x', run: runs.run(file) })).outcome, 'refused');
    assert.equal(runs.seen.length, 0);
    assert.equal(readFileSync(file, 'utf8'), 'ab');
  });

  it('refuses to judge when the test command could not start or was stopped', async () => {
    for (const broken of [{ status: null, error: new Error('spawn ENOENT') }, { status: null, signal: 'SIGTERM' }]) {
      const file = sourceFile();

      const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runsInTurn(PASSED, broken).run(file) });

      assert.equal(result.outcome, 'refused');
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
    }
  });

  it('puts the file back when running the tests throws', async () => {
    const file = sourceFile();
    let runs = 0;

    await assert.rejects(
      tryWithout({
        file,
        find: 'spent > budget',
        replace: 'false',
        run: () => {
          runs += 1;
          if (runs === 2) throw new Error('runner crashed');
          return PASSED;
        },
      }),
      /runner crashed/,
    );
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('puts back a file left changed by a run that was killed, before trying again', async () => {
    const file = sourceFile();
    writeFileSync(file, 'if (false) return over;\nreturn within;\n');
    leftByACrashedRun(file, { written: 'if (false) return over;\nreturn within;\n' });
    const runs = runsInTurn(PASSED, FAILED);

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.equal(runs.seen[0], SOURCE);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('keeps the original beside the file and refuses, when the file was edited after a run that was killed', async () => {
    const file = sourceFile();
    writeFileSync(file, `if (false) return over;\nreturn within;\n${EDIT}`);
    leftByACrashedRun(file, { written: 'if (false) return over;\nreturn within;\n' });
    const runs = runsInTurn(PASSED, FAILED);

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.fileState, 'kept');
    assert.equal(runs.seen.length, 0);
    assert.equal(readFileSync(file, 'utf8'), `if (false) return over;\nreturn within;\n${EDIT}`);
    assert.equal(readFileSync(originalCopyOf(file), 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  for (const [name, leftBehind] of [
    ['another run is still trying the file', (file) => leftByACrashedRun(file, { pid: process.pid, written: SOURCE })],
    ['a backup it cannot read is left beside the file', (file) => writeFileSync(backupOf(file), SOURCE)],
    ['an original kept from an earlier edit is still beside the file', (file) => writeFileSync(originalCopyOf(file), SOURCE)],
  ]) {
    it(`refuses to start, and touches nothing, when ${name}`, async () => {
      const file = sourceFile();
      leftBehind(file);
      const before = { backup: existsSync(backupOf(file)), kept: existsSync(originalCopyOf(file)) };
      const runs = runsInTurn(PASSED, FAILED);

      const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

      assert.equal(result.outcome, 'refused');
      assert.equal(result.fileState, 'untouched');
      assert.equal(runs.seen.length, 0);
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
      assert.deepEqual({ backup: existsSync(backupOf(file)), kept: existsSync(originalCopyOf(file)) }, before);
    });
  }

  it('holds a claim on the file from before the first run, so a second run on it is refused', async () => {
    const file = sourceFile();
    let second;
    const run = async () => {
      if (second === undefined) {
        assert.equal(JSON.parse(readFileSync(backupOf(file), 'utf8')).pid, process.pid);
        second = await tryWithout({ file, find: 'spent > budget', replace: 'true', run: () => PASSED });
      }
      return FAILED;
    };

    await tryEach({ file, run });

    assert.equal(second.outcome, 'refused');
    assert.equal(second.fileState, 'untouched');
    assert.match(second.message, /มีอีกรันกำลังลองไฟล์/);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('leaves the file as edited, keeps no copy, and lets go of the file, when it is edited during the first run', async () => {
    const file = sourceFile();
    const run = () => {
      writeFileSync(file, SOURCE + EDIT);
      return PASSED;
    };

    const result = await tryEach({ file, run });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.fileState, 'untouched');
    assert.equal(readFileSync(file, 'utf8'), SOURCE + EDIT);
    assert.equal(existsSync(originalCopyOf(file)), false);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('says the file is missing, without running the tests', async () => {
    const file = join(tempDir(), 'missing.ts');
    const runs = runsInTurn(PASSED, FAILED);

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.fileState, 'untouched');
    assert.match(result.message, /ไม่เจอไฟล์/);
    assert.equal(runs.seen.length, 0);
  });

  it('leaves the file alone and keeps the original beside it when someone edits the file during a run', async () => {
    const file = sourceFile();
    const run = (options) => {
      if (options.output === 'inherit' && readFileSync(file, 'utf8') !== SOURCE) writeFileSync(file, readFileSync(file, 'utf8') + EDIT);
      return readFileSync(file, 'utf8') === SOURCE ? PASSED : FAILED;
    };

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.fileState, 'kept');
    assert.equal(readFileSync(file, 'utf8'), `if (false) return over;\nreturn within;\n${EDIT}`);
    assert.equal(readFileSync(originalCopyOf(file), 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('counts a change as caught when the tests hang on it until the time runs out', async () => {
    const file = sourceFile();

    const result = await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runsInTurn(PASSED, TIMED_OUT).run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.match(result.message, /หมดเวลา/);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  for (const [firstRunMs, limitMs] of [
    [4000, 20_000],
    [1000, 10_000],
    [2000.1, 10_001],
  ]) {
    it(`gives each changed run ${limitMs} ms after a first run of ${firstRunMs} ms, five times as long but at least ten seconds, and no limit to the first run`, async () => {
      const file = sourceFile();
      const runs = runsInTurn(PASSED, FAILED);

      await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file), now: clockOf(0, firstRunMs) });

      assert.equal(runs.options[0].timeoutMs, undefined);
      assert.equal(runs.options[1].timeoutMs, limitMs);
    });
  }

  it('shows what the tests print, both before and after the change', async () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED);

    await tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.deepEqual(
      runs.options.map(({ output }) => output),
      ['inherit', 'inherit'],
    );
  });

  it('takes the replacement as plain text', async () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED);

    await tryWithout({ file, find: 'spent > budget', replace: "$' $&", run: runs.run(file) });

    assert.equal(runs.seen[1], "if ($' $&) return over;\nreturn within;\n");
  });

  for (const [name, find, replace] of [
    ['text that is missing', 'spent >= budget', 'x'],
    ['text found twice', 'return', 'x'],
    ['empty text', '', 'x'],
    ['a replacement that changes nothing', 'spent > budget', 'spent > budget'],
  ]) {
    it(`refuses ${name}, without touching the file or running the tests`, async () => {
      const file = sourceFile();
      const runs = runsInTurn(PASSED, PASSED);

      const result = await tryWithout({ file, find, replace, run: runs.run(file) });

      assert.equal(result.outcome, 'refused');
      assert.equal(runs.seen.length, 0);
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
    });
  }
});

describe('คำสั่งรันเทสต์', () => {
  it('runs a command given as separate words', async () => {
    assert.equal((await runnerOf(['node', '-e', 'process.exit(4)'])()).status, 4);
  });

  it('runs a command given as one line, as a shell would, since zsh passes an unsplit variable as one word', async () => {
    assert.equal((await runnerOf(['node -e "process.exit(3)"'])()).status, 3);
  });

  it('runs a command whose first word is a path with a space in it, given apart from its arguments', async () => {
    const dir = join(tempDir(), 'with space');
    mkdirSync(dir);
    const node = join(dir, 'node');
    symlinkSync(process.execPath, node);

    assert.equal((await runnerOf([node, '-e', 'process.exit(5)'])()).status, 5);
  });

  it('runs a one-word command as it is, without a shell reading $ in it', async () => {
    const program = join(tempDir(), 'exit-5$x');
    writeFileSync(program, '#!/usr/bin/env node\nprocess.exit(5);\n');
    chmodSync(program, 0o755);

    assert.equal((await runnerOf([program])()).status, 5);
  });

  it('gives the command no input, so a program that reads input finishes instead of waiting', { timeout: 15_000 }, async () => {
    const result = await runnerOf(['node'])({ timeoutMs: 10_000 });

    assert.equal(result.status, 0);
    assert.equal(result.timedOut, false);
  });

  it('collects what the command prints when asked to, and drops it when asked to', async () => {
    const command = ['node', '-e', 'console.log("to-out"); console.error("to-err")'];

    const captured = await runnerOf(command)({ output: 'capture' });
    const ignored = await runnerOf(command)({ output: 'ignore' });

    assert.match(captured.output, /to-out/);
    assert.match(captured.output, /to-err/);
    assert.equal(ignored.output, '');
  });

  it('stops a command that runs past its time limit, and says it timed out', { timeout: 15_000 }, async () => {
    for (const command of [['node', '-e', 'setTimeout(() => {}, 60000)'], ['node -e "setTimeout(() => {}, 60000)"']]) {
      const started = Date.now();

      const result = await runnerOf(command)({ timeoutMs: 300 });

      assert.equal(result.timedOut, true);
      assert.ok(Date.now() - started < 10_000);
    }
  });

  it('stops on time a command that ignores the polite stop signal', { timeout: 15_000 }, async () => {
    const started = Date.now();

    const result = await runnerOf(['node', '-e', "process.on('SIGTERM', () => {}); setTimeout(() => {}, 60000)"])({ timeoutMs: 300 });

    assert.equal(result.timedOut, true);
    assert.ok(Date.now() - started < 10_000);
  });

  it('stops the processes the command started too, when the time runs out', { timeout: 15_000 }, async () => {
    const pidFile = join(tempDir(), 'grandchild.pid');
    const program = [
      "const { spawn } = require('node:child_process');",
      "const grandchild = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });",
      `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(grandchild.pid));`,
      'setTimeout(() => {}, 60000);',
    ].join('\n');

    const result = await runnerOf(['node', '-e', program])({ timeoutMs: 1000 });

    assert.equal(result.timedOut, true);
    const grandchild = Number(readFileSync(pidFile, 'utf8'));
    await until(() => !stillRunning(grandchild));
  });

  it('asks the command to stop first, so it can clean up, before stopping it by force', { timeout: 15_000 }, async () => {
    const cleaned = join(tempDir(), 'cleaned');
    const program = `process.on('SIGTERM', () => { require('node:fs').writeFileSync(${JSON.stringify(cleaned)}, 'yes'); process.exit(0); }); setTimeout(() => {}, 60000);`;

    const result = await runnerOf(['node', '-e', program])({ timeoutMs: 500 });

    assert.equal(result.timedOut, true);
    assert.equal(readFileSync(cleaned, 'utf8'), 'yes');
  });

  it('does not wait for a background process the command left behind, even while collecting its output', { timeout: 15_000 }, async () => {
    const started = Date.now();

    const result = await runnerOf(['sleep 30 & echo tests done'])({ output: 'capture' });

    assert.equal(result.status, 0);
    assert.match(result.output, /tests done/);
    assert.ok(Date.now() - started < 10_000);
  });

  it('stops only the command itself, not what it started, where commands do not get their own group', { timeout: 15_000 }, async () => {
    const pidFile = join(tempDir(), 'grandchild.pid');
    const program = [
      "const { spawn } = require('node:child_process');",
      "const grandchild = spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { stdio: 'ignore' });",
      `require('node:fs').writeFileSync(${JSON.stringify(pidFile)}, String(grandchild.pid));`,
      'setTimeout(() => {}, 60000);',
    ].join('\n');
    const child = spawn('node', ['-e', program], { stdio: 'ignore' });
    const exited = new Promise((resolve) => child.on('exit', resolve));
    await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8') !== '');
    const grandchild = Number(readFileSync(pidFile, 'utf8'));

    stopTree(child, false);
    await exited;

    assert.equal(stillRunning(grandchild), true);
    process.kill(grandchild, 'SIGKILL');
  });

  it('stops nothing and throws nothing for a command that never started or has already finished', async () => {
    const finished = spawn('node', ['-e', '0']);
    await new Promise((resolve) => finished.on('close', resolve));

    assert.doesNotThrow(() => stopTree({ pid: undefined }));
    assert.doesNotThrow(() => stopTree(finished));
  });
});

function mutationsOf(source, fileName = 'rule.ts') {
  return conditionMutationsOf(source, fileName).map(({ line, from, to }) => ({ line, from, to }));
}

describe('หาเงื่อนไขทุกจุดในไฟล์', () => {
  it('turns every condition, and each part of a condition joined by && or ||, into true and into false, and moves the edge of each < or >', () => {
    const source = [
      'export function note(saved: number, refilled: number, rows: string[]) {',
      "  if (saved > 0 && refilled !== 0) return 'a';",
      "  return rows.length >= 7 ? 'b' : null;",
      '}',
      '',
    ].join('\n');

    assert.deepEqual(mutationsOf(source), [
      { line: 2, from: 'saved > 0 && refilled !== 0', to: 'true' },
      { line: 2, from: 'saved > 0 && refilled !== 0', to: 'false' },
      { line: 2, from: 'saved > 0', to: 'true' },
      { line: 2, from: 'saved > 0', to: 'false' },
      { line: 2, from: 'saved > 0', to: 'saved >= 0' },
      { line: 2, from: 'refilled !== 0', to: 'true' },
      { line: 2, from: 'refilled !== 0', to: 'false' },
      { line: 3, from: 'rows.length >= 7', to: 'true' },
      { line: 3, from: 'rows.length >= 7', to: 'false' },
      { line: 3, from: 'rows.length >= 7', to: 'rows.length > 7' },
    ]);
  });

  it('takes a comparison outside an if, such as one a function returns, and a value that only shows behind &&', () => {
    const source = [
      'export const hasMore = (rows: string[]) => rows.length > 7;',
      'export const Note = ({ shown }: { shown: boolean }) => <p>{shown && <b>hi</b>}</p>;',
      '',
    ].join('\n');

    assert.deepEqual(mutationsOf(source, 'note.tsx'), [
      { line: 1, from: 'rows.length > 7', to: 'true' },
      { line: 1, from: 'rows.length > 7', to: 'false' },
      { line: 1, from: 'rows.length > 7', to: 'rows.length >= 7' },
      { line: 2, from: 'shown', to: 'true' },
      { line: 2, from: 'shown', to: 'false' },
    ]);
  });

  it('takes every kind of comparison wherever it is, and moves the edge of < and <= as well', () => {
    const source = 'export const checks = (x: number) => [x < 1, x <= 2, x == 3, x != 4, x === 5, x !== 6];\n';

    assert.deepEqual(mutationsOf(source), [
      { line: 1, from: 'x < 1', to: 'true' },
      { line: 1, from: 'x < 1', to: 'false' },
      { line: 1, from: 'x < 1', to: 'x <= 1' },
      { line: 1, from: 'x <= 2', to: 'true' },
      { line: 1, from: 'x <= 2', to: 'false' },
      { line: 1, from: 'x <= 2', to: 'x < 2' },
      { line: 1, from: 'x == 3', to: 'true' },
      { line: 1, from: 'x == 3', to: 'false' },
      { line: 1, from: 'x != 4', to: 'true' },
      { line: 1, from: 'x != 4', to: 'false' },
      { line: 1, from: 'x === 5', to: 'true' },
      { line: 1, from: 'x === 5', to: 'false' },
      { line: 1, from: 'x !== 6', to: 'true' },
      { line: 1, from: 'x !== 6', to: 'false' },
    ]);
  });

  it('takes the condition of while, do, for and ?:, looks inside brackets, and leaves arithmetic in one piece', () => {
    const source = [
      'export function walk(busy: boolean, more: boolean, ready: boolean, open: boolean, paid: boolean, free: boolean, spent: number, budget: number) {',
      '  while (busy) wait();',
      '  do step(); while (more);',
      '  for (; ready; ) go();',
      "  const label = open ? 'open' : 'closed';",
      '  if ((paid || free) && open) enter(label);',
      '  if (spent - budget) warn();',
      '}',
      '',
    ].join('\n');

    assert.deepEqual(mutationsOf(source), [
      { line: 2, from: 'busy', to: 'true' },
      { line: 2, from: 'busy', to: 'false' },
      { line: 3, from: 'more', to: 'true' },
      { line: 3, from: 'more', to: 'false' },
      { line: 4, from: 'ready', to: 'true' },
      { line: 4, from: 'ready', to: 'false' },
      { line: 5, from: 'open', to: 'true' },
      { line: 5, from: 'open', to: 'false' },
      { line: 6, from: '(paid || free) && open', to: 'true' },
      { line: 6, from: '(paid || free) && open', to: 'false' },
      { line: 6, from: '(paid || free)', to: 'true' },
      { line: 6, from: '(paid || free)', to: 'false' },
      { line: 6, from: 'paid || free', to: 'paid' },
      { line: 6, from: 'paid || free', to: 'free' },
      { line: 6, from: 'paid', to: 'true' },
      { line: 6, from: 'paid', to: 'false' },
      { line: 6, from: 'free', to: 'true' },
      { line: 6, from: 'free', to: 'false' },
      { line: 6, from: 'open', to: 'true' },
      { line: 6, from: 'open', to: 'false' },
      { line: 7, from: 'spent - budget', to: 'true' },
      { line: 7, from: 'spent - budget', to: 'false' },
    ]);
  });

  it('keeps only one side of each || or ?? fallback, wherever it is', () => {
    const source = 'export const fields = (note: string, saved: number | null) => [note || null, saved ?? 0];\n';

    assert.deepEqual(mutationsOf(source), [
      { line: 1, from: 'note || null', to: 'note' },
      { line: 1, from: 'note || null', to: 'null' },
      { line: 1, from: 'saved ?? 0', to: 'saved' },
      { line: 1, from: 'saved ?? 0', to: '0' },
    ]);
  });

  it('looks inside !( ) around parts joined by && or ||, and leaves a plain !x, or another sign before brackets, in one piece', () => {
    const source = [
      'export function gate(paid: boolean, free: boolean, ready: boolean) {',
      '  if (!(paid || free)) stop();',
      '  if (!ready) wait();',
      '  if (+(paid || free)) count();',
      '}',
      '',
    ].join('\n');

    assert.deepEqual(mutationsOf(source), [
      { line: 2, from: '!(paid || free)', to: 'true' },
      { line: 2, from: '!(paid || free)', to: 'false' },
      { line: 2, from: 'paid || free', to: 'paid' },
      { line: 2, from: 'paid || free', to: 'free' },
      { line: 2, from: 'paid', to: 'true' },
      { line: 2, from: 'paid', to: 'false' },
      { line: 2, from: 'free', to: 'true' },
      { line: 2, from: 'free', to: 'false' },
      { line: 3, from: '!ready', to: 'true' },
      { line: 3, from: '!ready', to: 'false' },
      { line: 4, from: '+(paid || free)', to: 'true' },
      { line: 4, from: '+(paid || free)', to: 'false' },
      { line: 4, from: 'paid || free', to: 'paid' },
      { line: 4, from: 'paid || free', to: 'free' },
    ]);
  });

  it('replaces Math.max and Math.min with each of their values, and leaves other calls alone', () => {
    const source = [
      'export const limits = (left: number, share: number, x: number, other: { max(a: number, b: number): number }) =>',
      '  [Math.max(left, 0), Math.min(share, 1), Math.round(x), other.max(left, share)];',
      '',
    ].join('\n');

    assert.deepEqual(mutationsOf(source), [
      { line: 2, from: 'Math.max(left, 0)', to: 'left' },
      { line: 2, from: 'Math.max(left, 0)', to: '0' },
      { line: 2, from: 'Math.min(share, 1)', to: 'share' },
      { line: 2, from: 'Math.min(share, 1)', to: '1' },
    ]);
  });

  it('takes away each trim, and leaves other methods alone', () => {
    const source = 'export const tidy = (text: string, list: string[]) => [text.trim(), text.trimStart(), text.trimEnd(), list.join()];\n';

    assert.deepEqual(mutationsOf(source), [
      { line: 1, from: 'text.trim()', to: 'text' },
      { line: 1, from: 'text.trimStart()', to: 'text' },
      { line: 1, from: 'text.trimEnd()', to: 'text' },
    ]);
  });

  it('reads a .ts file as TypeScript without JSX, so an old-style type cast is not taken for a tag', () => {
    assert.deepEqual(mutationsOf('const ready = <boolean>raw;\nif (ready) go();\n', 'cast.ts'), [
      { line: 2, from: 'ready', to: 'true' },
      { line: 2, from: 'ready', to: 'false' },
    ]);
  });

  it('skips a change that would leave the text as it is, such as true in place of a while (true)', () => {
    const source = 'while (true) {\n  if (done) break;\n}\n';

    assert.deepEqual(mutationsOf(source), [
      { line: 1, from: 'true', to: 'false' },
      { line: 2, from: 'done', to: 'true' },
      { line: 2, from: 'done', to: 'false' },
    ]);
  });

  it('puts brackets around a value that needs them, and keeps a spread value inside the call', () => {
    const source = [
      'export const left = (a: number, b: number, c: number, known: number[]) =>',
      '  [a - Math.max(b - c, 0), Math.min(0, ...known), Math.max(...known), a ?? (b || c), a ?? null];',
      '',
    ].join('\n');

    assert.deepEqual(mutationsOf(source), [
      { line: 2, from: 'Math.max(b - c, 0)', to: '(b - c)' },
      { line: 2, from: 'Math.max(b - c, 0)', to: '0' },
      { line: 2, from: 'Math.min(0, ...known)', to: '0' },
      { line: 2, from: 'Math.min(0, ...known)', to: 'Math.min(...known)' },
      { line: 2, from: 'a ?? (b || c)', to: 'a' },
      { line: 2, from: 'a ?? (b || c)', to: '(b || c)' },
      { line: 2, from: 'b || c', to: 'b' },
      { line: 2, from: 'b || c', to: 'c' },
      { line: 2, from: 'a ?? null', to: 'a' },
      { line: 2, from: 'a ?? null', to: 'null' },
    ]);
  });

  it('finds nothing to change in code without conditions', () => {
    assert.deepEqual(mutationsOf('export const total = (a: number, b: number): number => a + b;\n'), []);
  });
});

describe('ลองทุกเงื่อนไขในไฟล์', () => {
  it('runs the tests once as they are, then once for each change, lists the changes no test caught, and puts the file back', async () => {
    const file = sourceFile();
    const seen = [];
    const run = () => {
      const text = readFileSync(file, 'utf8');
      seen.push(text);
      return /true|false/.test(text) ? FAILED : PASSED;
    };

    const result = await tryEach({ file, run });

    assert.equal(result.outcome, 'unguarded');
    assert.deepEqual(
      result.results.map(({ line, from, to, guarded }) => ({ line, from, to, guarded })),
      [
        { line: 1, from: 'spent > budget', to: 'true', guarded: true },
        { line: 1, from: 'spent > budget', to: 'false', guarded: true },
        { line: 1, from: 'spent > budget', to: 'spent >= budget', guarded: false },
      ],
    );
    assert.deepEqual(seen, [
      SOURCE,
      'if (true) return over;\nreturn within;\n',
      'if (false) return over;\nreturn within;\n',
      'if (spent >= budget) return over;\nreturn within;\n',
    ]);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('keeps what the first run prints to show if it fails, and drops what the changed runs print', async () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED, FAILED, FAILED);

    await tryEach({ file, run: runs.run(file) });

    assert.deepEqual(
      runs.options.map(({ output }) => output),
      ['capture', 'ignore', 'ignore', 'ignore'],
    );
  });

  it('hands back what the first run printed when the tests already fail before anything is changed', async () => {
    const file = sourceFile();

    const result = await tryEach({ file, run: runsInTurn({ status: 1, output: 'database is down' }).run(file) });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.output, 'database is down');
  });

  it('says which change it is about to try, before each changed run', async () => {
    const file = sourceFile();
    const told = [];
    const run = () => {
      told.push(`ran ${readFileSync(file, 'utf8').split('\n')[0]}`);
      return told.length === 1 ? PASSED : FAILED;
    };

    await tryEach({ file, run, onChange: (point, index, total) => told.push(`${index + 1}/${total} ${point.to}`) });

    assert.deepEqual(told, [
      'ran if (spent > budget) return over;',
      '1/3 true',
      'ran if (true) return over;',
      '2/3 false',
      'ran if (false) return over;',
      '3/3 spent >= budget',
      'ran if (spent >= budget) return over;',
    ]);
  });

  it('counts a change the tests hang on until the time runs out as caught, lists it apart, and goes on to the next change', async () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, TIMED_OUT, FAILED, PASSED);

    const result = await tryEach({ file, run: runs.run(file) });

    assert.deepEqual(
      result.results.map(({ guarded }) => guarded),
      [true, true, false],
    );
    assert.equal(runs.seen.length, 4);
    assert.match(result.message, /เทสต์ค้างจนหมดเวลา 1 จุด นับว่ามีเทสต์คุม:\n {2}บรรทัด 1: spent > budget → true$/);
  });

  it('says every change was caught when the tests fail for each of them', async () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED, FAILED, FAILED);

    const result = await tryEach({ file, run: runs.run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.equal(result.message, 'มีเทสต์คุมครบทั้ง 3 จุด');
  });

  it('writes a condition that spans lines on one line in its report', async () => {
    const file = sourceFile();
    writeFileSync(file, 'if (spent >\n    budget) return over;\n');
    const runs = runsInTurn(PASSED, FAILED, FAILED, PASSED);

    const result = await tryEach({ file, run: runs.run(file) });

    assert.match(result.message, /\n {2}บรรทัด 1: spent > budget → spent >= budget$/);
  });

  it('refuses to judge when the tests already fail before anything is changed, or a run breaks partway, and puts the file back', async () => {
    for (const results of [[FAILED], [PASSED, FAILED, { status: null, signal: 'SIGTERM' }]]) {
      const file = sourceFile();
      const runs = runsInTurn(...results);

      const result = await tryEach({ file, run: runs.run(file) });

      assert.equal(result.outcome, 'refused');
      assert.equal(runs.seen.length, results.length);
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
      assert.equal(existsSync(backupOf(file)), false);
    }
  });

  it('puts back a file left changed by a run that was killed, before trying again', async () => {
    const file = sourceFile();
    writeFileSync(file, 'if (true) return over;\nreturn within;\n');
    leftByACrashedRun(file, { written: 'if (true) return over;\nreturn within;\n' });
    const runs = runsInTurn(PASSED, FAILED, FAILED, FAILED);

    const result = await tryEach({ file, run: runs.run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.equal(runs.seen[0], SOURCE);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('stops before the next change, writes nothing over the file, and keeps the original beside it, when someone edits the file during a run', async () => {
    const file = sourceFile();
    const runs = [];
    const run = () => {
      runs.push(readFileSync(file, 'utf8'));
      if (runs.length === 2) writeFileSync(file, readFileSync(file, 'utf8') + EDIT);
      return runs.length === 1 ? PASSED : FAILED;
    };

    const result = await tryEach({ file, run });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.fileState, 'kept');
    assert.equal(runs.length, 2);
    assert.equal(readFileSync(file, 'utf8'), `if (true) return over;\nreturn within;\n${EDIT}`);
    assert.equal(readFileSync(originalCopyOf(file), 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('stops and keeps the original beside the path, without crashing, when the file is deleted during a run', async () => {
    const file = sourceFile();
    const runs = [];
    const run = () => {
      runs.push('run');
      if (runs.length === 2) rmSync(file);
      return runs.length === 1 ? PASSED : FAILED;
    };

    const result = await tryEach({ file, run });

    assert.equal(result.outcome, 'refused');
    assert.equal(result.fileState, 'kept');
    assert.equal(existsSync(file), false);
    assert.equal(readFileSync(originalCopyOf(file), 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('refuses a file without conditions, without running the tests', async () => {
    const file = sourceFile();
    writeFileSync(file, 'export const total = (a: number, b: number): number => a + b;\n');
    const runs = runsInTurn(PASSED);

    assert.equal((await tryEach({ file, run: runs.run(file) })).outcome, 'refused');
    assert.equal(runs.seen.length, 0);
  });
});

describe('สั่งจากบรรทัดคำสั่ง', () => {
  function checker(dir) {
    const check = join(dir, 'check.mjs');
    writeFileSync(
      check,
      [
        "import { appendFileSync, readFileSync, writeFileSync } from 'node:fs';",
        'const [file, pidFile] = process.argv.slice(2);',
        "const changed = /true|false/.test(readFileSync(file, 'utf8'));",
        "console.log('TEST-RUNNER-NOISE');",
        'if (process.env.HOLD_OUTPUT_PID) {',
        "  const holder = (await import('node:child_process')).spawn(process.execPath, ['-e', 'setTimeout(() => {}, 60000)'], { detached: true, stdio: 'inherit' });",
        '  writeFileSync(process.env.HOLD_OUTPUT_PID, String(holder.pid));',
        '}',
        'if (changed && process.env.CLEAN_UP_ON_STOP) {',
        "  process.on('SIGTERM', () => setTimeout(() => { writeFileSync(process.env.CLEAN_UP_ON_STOP, 'yes'); process.exit(1); }, 300));",
        '}',
        `if (changed && process.env.EDIT_WHEN_CHANGED) appendFileSync(file, ${JSON.stringify(EDIT)});`,
        'if (changed && pidFile) writeFileSync(pidFile, String(process.pid));',
        'if (changed && process.env.HANG_WHEN_CHANGED) setTimeout(() => {}, 60000);',
        'else process.exit(changed || process.env.FAIL_FIRST ? 1 : 0);',
        '',
      ].join('\n'),
    );
    return check;
  }

  function cli(words, env = {}) {
    const result = spawnSync('node', [SCRIPT, ...words], { encoding: 'utf8', env: { ...process.env, ...env }, timeout: 60_000, killSignal: 'SIGKILL' });
    assert.equal(result.error, undefined);
    return result;
  }

  it('refuses to start with no note about the file when an original kept from an earlier edit is still beside it', () => {
    const file = sourceFile();
    writeFileSync(originalCopyOf(file), SOURCE);

    const result = cli(['--each', file, '--', 'node', '-e', '0']);

    assert.equal(result.status, 2);
    assert.match(result.stdout, /^\nมีไฟล์ก่อนลองค้างอยู่ที่ .+ก่อนรันใหม่\n$/);
  });

  it('refuses with exit 2 and says to install packages when it cannot load TypeScript', () => {
    const dir = tempDir();
    mkdirSync(join(dir, 'scripts'));
    mkdirSync(join(dir, 'api'));
    writeFileSync(join(dir, 'api', 'package.json'), '{}');
    const script = join(dir, 'scripts', 'try-without.mjs');
    writeFileSync(script, readFileSync(SCRIPT, 'utf8'));
    writeFileSync(join(dir, 'scripts', 'working-copy.mjs'), readFileSync(WORKING_COPY, 'utf8'));
    const file = join(dir, 'rule.ts');
    writeFileSync(file, SOURCE);

    const result = spawnSync('node', [script, '--each', file, '--', 'node', '-e', '0'], { encoding: 'utf8', timeout: 60_000 });

    assert.equal(result.status, 2);
    assert.match(result.stdout, /โหลด TypeScript .+ pnpm install/);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('puts the file back and writes no change when told to stop during the first run, even if the tests then pass', { timeout: 20_000 }, async () => {
    const file = sourceFile();
    const pidFile = join(file, '..', 'first.pid');
    const check = join(file, '..', 'first.mjs');
    writeFileSync(check, `import { writeFileSync } from 'node:fs';\nprocess.on('SIGTERM', () => setTimeout(() => process.exit(0), 100));\nwriteFileSync(${JSON.stringify(pidFile)}, String(process.pid));\nsetTimeout(() => {}, 60000);\n`);
    const tool = spawn('node', [SCRIPT, '--each', file, '--', 'node', check]);
    let stdout = '';
    let stderr = '';
    tool.stdout.on('data', (chunk) => (stdout += chunk));
    tool.stderr.on('data', (chunk) => (stderr += chunk));
    const exited = new Promise((resolve) => tool.on('close', resolve));
    await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8') !== '');

    tool.kill('SIGTERM');
    const status = await exited;

    assert.equal(status, 2);
    assert.equal(stdout, `\nหยุดตามสัญญาณ SIGTERM\nไฟล์ ${file} เหมือนก่อนรันแล้ว\n`);
    assert.equal(stderr, '');
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('lists only the changes no test caught, says each change as it tries it, keeps the test output out of the way, and exits 1 when there is one', () => {
    const file = sourceFile();
    const check = checker(join(file, '..'));

    const result = cli(['--each', file, '--', `node ${check} ${file}`]);

    assert.equal(result.status, 1);
    assert.doesNotMatch(result.stdout, /TEST-RUNNER-NOISE/);
    assert.doesNotMatch(result.stderr, /TEST-RUNNER-NOISE/);
    assert.match(result.stderr, /^1\/3 บรรทัด 1: spent > budget → true$/m);
    assert.match(result.stderr, /^3\/3 บรรทัด 1: spent > budget → spent >= budget$/m);
    assert.match(result.stdout, /ไม่มีเทสต์คุม 1 จาก 3 จุด/);
    assert.match(result.stdout, /^ {2}บรรทัด 1: spent > budget → spent >= budget$/m);
    assert.doesNotMatch(result.stdout, /→ true|→ false/);
    assert.match(result.stdout, new RegExp(`^ไฟล์ ${file} เหมือนก่อนรันแล้ว$`, 'm'));
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('shows what the tests printed when they already fail before anything is changed', () => {
    const file = sourceFile();
    const check = checker(join(file, '..'));

    const result = cli(['--each', file, '--', 'node', check, file], { FAIL_FIRST: '1' });

    assert.equal(result.status, 2);
    assert.match(result.stderr, /TEST-RUNNER-NOISE/);
    assert.match(result.stdout, /เทสต์ล้มอยู่แล้วก่อนเปลี่ยนอะไร/);
  });

  it('tries one change and shows the test output as it runs, when given the text to change', () => {
    const file = sourceFile();
    const check = checker(join(file, '..'));

    const result = cli([file, 'spent > budget', 'false', '--', 'node', check, file]);

    assert.equal(result.status, 0);
    assert.match(result.stdout, /TEST-RUNNER-NOISE/);
    assert.match(result.stdout, /เทสต์ล้มเมื่อเปลี่ยนเงื่อนไขนี้/);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('stops, writes nothing over the file, and says where the original is, when the file is edited during a run', () => {
    const file = sourceFile();
    const check = checker(join(file, '..'));

    const result = cli(['--each', file, '--', 'node', check, file], { EDIT_WHEN_CHANGED: '1' });

    assert.equal(result.status, 2);
    assert.match(result.stdout, /หยุดกลางทาง เพราะไฟล์ .+ ถูกแก้หรือหายไประหว่างรัน/);
    assert.match(result.stdout, new RegExp(`^ไม่ได้เขียนทับไฟล์ ${file} ไฟล์ก่อนลองเก็บไว้ที่ ${originalCopyOf(file)}$`, 'm'));
    assert.doesNotMatch(result.stdout, /เหมือนก่อนรันแล้ว/);
    assert.ok(readFileSync(file, 'utf8').endsWith(EDIT));
    assert.equal(readFileSync(originalCopyOf(file), 'utf8'), SOURCE);
  });

  it('says a missing file is missing, without a file note, and exits 2', () => {
    const file = join(tempDir(), 'missing.ts');

    const result = cli(['--each', file, '--', 'node', '-e', '0']);

    assert.equal(result.status, 2);
    assert.equal(result.stdout, `\nไม่เจอไฟล์ ${file}\n`);
    assert.equal(result.stderr, '');
  });

  it('keeps going and puts the file back when whoever reads its progress stops reading', { timeout: 30_000 }, async () => {
    const file = sourceFile();
    const check = checker(join(file, '..'));
    const tool = spawn('node', [SCRIPT, '--each', file, '--', 'node', check, file]);
    let stdout = '';
    tool.stdout.on('data', (chunk) => (stdout += chunk));
    tool.stderr.once('data', () => tool.stderr.destroy());
    const status = await new Promise((resolve) => tool.on('close', resolve));

    assert.equal(status, 1);
    assert.match(stdout, /ไม่มีเทสต์คุม 1 จาก 3 จุด/);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  async function stoppedMidRun(env, { againAfterReport = false } = {}) {
    const file = sourceFile();
    const pidFile = join(file, '..', 'check.pid');
    const check = checker(join(file, '..'));
    const tool = spawn('node', [SCRIPT, '--each', file, '--', 'node', check, file, pidFile], { env: { ...process.env, HANG_WHEN_CHANGED: '1', ...env } });
    let stdout = '';
    tool.stdout.on('data', (chunk) => (stdout += chunk));
    const exited = new Promise((resolve) => tool.on('close', resolve));

    await until(() => existsSync(pidFile) && readFileSync(pidFile, 'utf8') !== '');
    const stoppedAt = Date.now();
    tool.kill('SIGTERM');
    if (againAfterReport) {
      await until(() => stdout.includes('หยุดตามสัญญาณ'));
      tool.kill('SIGTERM');
    }
    const status = await exited;
    return { file, status, stdout, check: Number(readFileSync(pidFile, 'utf8')), tookMs: Date.now() - stoppedAt };
  }

  it('stops when told to, also stops the test run, puts the file back and exits 2', { timeout: 20_000 }, async () => {
    const { file, status, stdout, check } = await stoppedMidRun({});

    assert.equal(status, 2);
    assert.equal(stdout, `\nหยุดตามสัญญาณ SIGTERM\nไฟล์ ${file} เหมือนก่อนรันแล้ว\n`);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
    assert.equal(existsSync(originalCopyOf(file)), false);
    await until(() => !stillRunning(check));
  });

  it('reports once when told to stop again while it waits for the test run to clean up', { timeout: 20_000 }, async () => {
    const { file, status, stdout } = await stoppedMidRun({ CLEAN_UP_ON_STOP: join(tempDir(), 'cleaned') }, { againAfterReport: true });

    assert.equal(status, 2);
    assert.equal(stdout, `\nหยุดตามสัญญาณ SIGTERM\nไฟล์ ${file} เหมือนก่อนรันแล้ว\n`);
    assert.equal(existsSync(originalCopyOf(file)), false);
  });

  it('can run again on the same file right after being stopped', { timeout: 30_000 }, async () => {
    const { file } = await stoppedMidRun({});
    const check = checker(join(file, '..'));

    const result = cli(['--each', file, '--', 'node', check, file]);

    assert.equal(result.status, 1);
    assert.match(result.stdout, /ไม่มีเทสต์คุม 1 จาก 3 จุด/);
  });

  it('waits for the test run to clean up after being told to stop, without waiting longer than it needs', { timeout: 20_000 }, async () => {
    const cleaned = join(tempDir(), 'cleaned');

    const { status, tookMs } = await stoppedMidRun({ CLEAN_UP_ON_STOP: cleaned });

    assert.equal(status, 2);
    assert.equal(readFileSync(cleaned, 'utf8'), 'yes');
    assert.ok(tookMs < 1500, `took ${tookMs} ms`);
  });

  it('gives up waiting after a short while for output held open by a process outside the test run', { timeout: 20_000 }, async () => {
    const file = sourceFile();
    const holderPid = join(file, '..', 'holder.pid');
    const check = checker(join(file, '..'));
    const tool = spawn('node', [SCRIPT, '--each', file, '--', 'node', check, file], { env: { ...process.env, HOLD_OUTPUT_PID: holderPid } });
    const exited = new Promise((resolve) => tool.on('close', resolve));
    await until(() => existsSync(holderPid) && readFileSync(holderPid, 'utf8') !== '');
    const holder = Number(readFileSync(holderPid, 'utf8'));
    await new Promise((resolve) => setTimeout(resolve, 200));

    tool.kill('SIGTERM');
    const status = await exited;
    process.kill(-holder, 'SIGKILL');

    assert.equal(status, 2);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('stops when told to without writing over a file edited during the run', { timeout: 20_000 }, async () => {
    const { file, status, stdout } = await stoppedMidRun({ EDIT_WHEN_CHANGED: '1' });

    assert.equal(status, 2);
    assert.equal(stdout, `\nหยุดตามสัญญาณ SIGTERM\nไม่ได้เขียนทับไฟล์ ${file} ไฟล์ก่อนลองเก็บไว้ที่ ${originalCopyOf(file)}\n`);
    assert.ok(readFileSync(file, 'utf8').endsWith(EDIT));
    assert.equal(readFileSync(originalCopyOf(file), 'utf8'), SOURCE);
  });

  for (const [name, words] of [
    ['without --', (file) => [file, 'spent > budget', 'false']],
    ['without -- after four words', (file) => [file, 'spent > budget', 'false', 'node']],
    ['without -- after --each and two words', (file) => ['--each', file, 'node']],
    ['without a command after --', (file) => [file, 'spent > budget', 'false', '--']],
    ['with -- first', () => ['--', 'node', '-e', '0']],
    ['with only two words before --', (file) => [file, 'spent > budget', '--', 'node', '-e', '0']],
    ['with --each and two words', (file) => ['--each', file, 'extra', '--', 'node', '-e', '0']],
    ['with --each not first', (file) => [file, '--each', 'extra', '--', 'node', '-e', '0']],
  ]) {
    it(`shows how to use it and exits 2 ${name}, leaving the file alone`, () => {
      const file = sourceFile();

      const result = cli(words(file));

      assert.equal(result.status, 2);
      assert.match(result.stderr, /^ใช้: node scripts\/try-without\.mjs/);
      assert.match(result.stderr, /exit code: 0 = มีเทสต์คุม, 1 = ไม่มีเทสต์คุม, 2 = รันไม่ได้หรือถูกปฏิเสธ/);
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
    });
  }

  it('exits 0 when every change was caught', () => {
    const file = sourceFile();
    const check = checker(join(file, '..'));
    writeFileSync(file, 'if (spent === budget) return over;\nreturn within;\n');

    const result = cli(['--each', file, '--', 'node', check, file]);

    assert.equal(result.status, 0);
    assert.match(result.stdout, /มีเทสต์คุมครบทั้ง 2 จุด/);
  });
});

describe('a file inside a git repo', () => {
  function repoWithRule() {
    const root = realpathSync(tempDir());
    spawnSync('git', ['init', '-q'], { cwd: root });
    mkdirSync(join(root, 'src'));
    const file = join(root, 'src', 'rule.ts');
    writeFileSync(file, SOURCE);
    const seenInRepo = join(root, 'seen.log');
    writeFileSync(
      join(root, 'check.mjs'),
      [
        "import { appendFileSync, readFileSync } from 'node:fs';",
        `appendFileSync(${JSON.stringify(seenInRepo)}, JSON.stringify({ cwd: process.cwd(), real: readFileSync(${JSON.stringify(file)}, 'utf8'), here: readFileSync('src/rule.ts', 'utf8') }) + '\\n');`,
        "process.exit(readFileSync('src/rule.ts', 'utf8').includes('spent > budget') ? 0 : 1);",
        '',
      ].join('\n'),
    );
    const runsSeen = () => readFileSync(seenInRepo, 'utf8').trim().split('\n').map((line) => JSON.parse(line));
    const tool = (...words) => spawnSync('node', [SCRIPT, ...words, '--', 'node', 'check.mjs'], { cwd: root, encoding: 'utf8', timeout: 60_000 });
    return { root, file, runsSeen, tool };
  }

  it('reads --in-place only as the first word, and keeps the rest of the request as it was', () => {
    assert.deepEqual(parsed(['--in-place', '--each', 'a.ts', '--', 'node', 'check.mjs']), { inPlace: true, each: true, file: 'a.ts', command: ['node', 'check.mjs'] });
    assert.deepEqual(parsed(['--each', 'a.ts', '--', 'node', 'check.mjs']), { inPlace: false, each: true, file: 'a.ts', command: ['node', 'check.mjs'] });
    assert.deepEqual(parsed(['--in-place', 'a.ts', 'x > 0', 'true', '--', 'node', 'check.mjs']), {
      inPlace: true,
      each: false,
      file: 'a.ts',
      find: 'x > 0',
      replace: 'true',
      command: ['node', 'check.mjs'],
    });
    assert.equal(parsed(['--each', '--in-place', 'a.ts', '--', 'node', 'check.mjs']), null);
    assert.equal(parsed(['a.ts', '--in-place', 'true', '--', 'node', 'check.mjs']), null);
  });

  it('is changed in a copy of the repo, never itself, and the copy is removed when done', () => {
    const { root, file, runsSeen, tool } = repoWithRule();

    const result = tool('--each', 'src/rule.ts');
    const runs = runsSeen();

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(runs.length > 1);
    assert.ok(runs.every((run) => run.real === SOURCE));
    assert.ok(runs.slice(1).every((run) => run.here !== SOURCE));
    assert.ok(runs.every((run) => run.cwd !== root));
    assert.equal(existsSync(runs[0].cwd), false);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
    assert.match(result.stdout, /src\/rule\.ts/);
  });

  it('is changed in the copy too when it is named by its full path', () => {
    const { file, runsSeen, tool } = repoWithRule();

    const result = tool('--each', file);
    const runs = runsSeen();

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(runs.every((run) => run.real === SOURCE));
    assert.ok(runs.slice(1).every((run) => run.here !== SOURCE));
  });

  it('is changed in the copy when the tool is run from a folder outside the repo, where the command then runs at the top of the copy', () => {
    const { file, runsSeen } = repoWithRule();
    const outside = realpathSync(tempDir());

    const result = spawnSync('node', [SCRIPT, '--each', file, '--', 'node', 'check.mjs'], { cwd: outside, encoding: 'utf8', timeout: 60_000 });
    const runs = runsSeen();

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(runs.every((run) => run.real === SOURCE));
    assert.ok(runs.slice(1).every((run) => run.here !== SOURCE));
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('is refused when git ignores it, because the copy does not hold it, and names --in-place as the way', () => {
    const { root, file, tool } = repoWithRule();
    writeFileSync(join(root, '.gitignore'), 'src/rule.ts\n');

    const result = tool('--each', 'src/rule.ts');

    assert.equal(result.status, 2, result.stdout + result.stderr);
    assert.match(result.stderr, /--in-place/);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(join(root, 'seen.log')), false);
  });

  it('is changed itself, with no copy, when --in-place asks for that', () => {
    const { root, file, runsSeen, tool } = repoWithRule();

    const result = tool('--in-place', '--each', 'src/rule.ts');
    const runs = runsSeen();

    assert.equal(result.status, 0, result.stdout + result.stderr);
    assert.ok(runs.every((run) => run.cwd === root));
    assert.ok(runs.slice(1).every((run) => run.real !== SOURCE));
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('removes the copy when the tool is stopped while the tests run', async () => {
    const { root, file } = repoWithRule();
    const started = join(root, 'started.cwd');
    writeFileSync(join(root, 'hang.mjs'), ["import { writeFileSync } from 'node:fs';", `writeFileSync(${JSON.stringify(started)}, process.cwd());`, 'setTimeout(() => {}, 60000);', ''].join('\n'));
    const tool = spawn('node', [SCRIPT, '--each', 'src/rule.ts', '--', 'node', 'hang.mjs'], { cwd: root, stdio: 'ignore' });
    const exited = new Promise((resolve) => tool.on('close', resolve));
    while (!existsSync(started)) await new Promise((resolve) => setTimeout(resolve, 50));
    const copy = readFileSync(started, 'utf8');

    tool.kill('SIGINT');
    const status = await exited;

    assert.equal(status, 2);
    assert.notEqual(copy, root);
    assert.equal(existsSync(copy), false);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });
});

describe('stopping every run and waiting', () => {
  it('comes back only once the command that was running has ended', async () => {
    const run = runnerOf(['node', '-e', 'setInterval(() => {}, 1000)']);
    let ended = false;
    const finished = run({ output: 'ignore' }).then(() => {
      ended = true;
    });
    await new Promise((resolve) => setTimeout(resolve, 300));

    await stopRunsAndWait();

    assert.equal(ended, true);
    await finished;
  });
});
