import assert from 'node:assert/strict';
import { test } from 'node:test';
import { changeOf, judge, libFilesToCheck, testOf } from './check-conditions.mjs';

const everythingExists = () => true;

test('checks only page logic files that changed, once each, and never their tests', () => {
  const changed = [
    'web/src/lib/food-hero.ts',
    'web/src/lib/food-hero.test.ts',
    'web/src/lib/food-hero.ts',
    'web/src/app/page.tsx',
    'api/src/budgets/food-allowance.ts',
    'web/src/lib/daily-food.ts',
  ];

  assert.deepEqual(libFilesToCheck(changed, everythingExists), ['web/src/lib/daily-food.ts', 'web/src/lib/food-hero.ts']);
});

test('skips a file that was deleted, and a file with no test beside it', () => {
  const onDisk = new Set(['web/src/lib/api.ts', 'web/src/lib/food-hero.ts', 'web/src/lib/food-hero.test.ts', 'web/src/lib/gone.test.ts']);
  const changed = ['web/src/lib/api.ts', 'web/src/lib/gone.ts', 'web/src/lib/food-hero.ts'];

  assert.deepEqual(libFilesToCheck(changed, (path) => onDisk.has(path)), ['web/src/lib/food-hero.ts']);
});

test('names the test beside a file', () => {
  assert.equal(testOf('web/src/lib/food-hero.ts'), 'web/src/lib/food-hero.test.ts');
});

test('names a change without its line, so an explanation survives lines moving', () => {
  assert.equal(changeOf({ line: 74, from: 'against !== null', to: 'true' }), 'against !== null → true');
});

test('asks for an explanation of every change the tests miss', () => {
  const explained = [{ change: 'a === null → false', why: 'narrowing only' }];

  assert.deepEqual(judge(['a === null → false', 'b < 0 → true'], explained), { unexplained: ['b < 0 → true'], stale: [] });
});

test('reports an explanation that no longer matches a change the tests miss', () => {
  const explained = [{ change: 'a === null → false', why: 'narrowing only' }];

  assert.deepEqual(judge([], explained), { unexplained: [], stale: ['a === null → false'] });
});

test('has nothing to report when the tests catch every change', () => {
  assert.deepEqual(judge([], []), { unexplained: [], stale: [] });
});
