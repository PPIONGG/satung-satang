import assert from 'node:assert/strict';
import { existsSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { backupOf, tryWithout } from './try-without.mjs';

const SOURCE = 'if (spent > budget) return over;\nreturn within;\n';
const PASSED = { status: 0 };
const FAILED = { status: 1 };

function sourceFile() {
  const file = join(mkdtempSync(join(tmpdir(), 'try-without-')), 'rule.ts');
  writeFileSync(file, SOURCE);
  return file;
}

function runsInTurn(...results) {
  const seen = [];
  return {
    seen,
    run: (file) => () => {
      seen.push(readFileSync(file, 'utf8'));
      return results[seen.length - 1];
    },
  };
}

describe('ลองถอดเงื่อนไขแล้วรันเทสต์', () => {
  it('says a test guards the condition when the tests pass as they are and fail without it, and puts the file back', () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED);

    const result = tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.deepEqual(runs.seen, [SOURCE, 'if (false) return over;\nreturn within;\n']);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('says nothing guards the condition when the tests still pass without it', () => {
    const file = sourceFile();

    const result = tryWithout({ file, find: 'spent > budget', replace: 'true', run: runsInTurn(PASSED, PASSED).run(file) });

    assert.equal(result.outcome, 'unguarded');
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('refuses to judge when the tests already fail before anything is changed', () => {
    const file = sourceFile();
    const runs = runsInTurn(FAILED);

    const result = tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'refused');
    assert.equal(runs.seen.length, 1);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
  });

  it('refuses to judge when the test command could not start or was stopped', () => {
    for (const broken of [{ status: null, error: new Error('spawn ENOENT') }, { status: null, signal: 'SIGTERM' }]) {
      const file = sourceFile();

      const result = tryWithout({ file, find: 'spent > budget', replace: 'false', run: runsInTurn(PASSED, broken).run(file) });

      assert.equal(result.outcome, 'refused');
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
    }
  });

  it('puts the file back when running the tests throws', () => {
    const file = sourceFile();
    let runs = 0;

    assert.throws(
      () =>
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

  it('puts back a file left changed by a run that was killed, before trying again', () => {
    const file = sourceFile();
    writeFileSync(backupOf(file), SOURCE);
    writeFileSync(file, 'if (false) return over;\nreturn within;\n');
    const runs = runsInTurn(PASSED, FAILED);

    const result = tryWithout({ file, find: 'spent > budget', replace: 'false', run: runs.run(file) });

    assert.equal(result.outcome, 'guarded');
    assert.equal(runs.seen[0], SOURCE);
    assert.equal(readFileSync(file, 'utf8'), SOURCE);
    assert.equal(existsSync(backupOf(file)), false);
  });

  it('takes the replacement as plain text', () => {
    const file = sourceFile();
    const runs = runsInTurn(PASSED, FAILED);

    tryWithout({ file, find: 'spent > budget', replace: "$' $&", run: runs.run(file) });

    assert.equal(runs.seen[1], "if ($' $&) return over;\nreturn within;\n");
  });

  for (const [name, find, replace] of [
    ['text that is missing', 'spent >= budget', 'x'],
    ['text found twice', 'return', 'x'],
    ['empty text', '', 'x'],
    ['a replacement that changes nothing', 'spent > budget', 'spent > budget'],
  ]) {
    it(`refuses ${name}, without touching the file or running the tests`, () => {
      const file = sourceFile();
      const runs = runsInTurn(PASSED, PASSED);

      const result = tryWithout({ file, find, replace, run: runs.run(file) });

      assert.equal(result.outcome, 'refused');
      assert.equal(runs.seen.length, 0);
      assert.equal(readFileSync(file, 'utf8'), SOURCE);
    });
  }
});
