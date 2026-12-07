import assert from 'node:assert/strict';
import { test } from 'node:test';
import { apiFilesToCheck, changeOf, judge, libFilesToCheck, testCommandOf, testOf } from './check-conditions.mjs';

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

  assert.deepEqual(judge({ unguarded: ['a === null → false', 'b < 0 → true'], tried: ['a === null → false', 'b < 0 → true'] }, explained), { unexplained: ['b < 0 → true'], stale: [] });
});

test('reports an explanation that no longer matches a change the tests miss', () => {
  const explained = [{ change: 'a === null → false', why: 'narrowing only' }];

  assert.deepEqual(judge({ unguarded: [], tried: ['a === null → false'] }, explained), { unexplained: [], stale: ['a === null → false'] });
});

test('has nothing to report when the tests catch every change', () => {
  assert.deepEqual(judge({ unguarded: [], tried: [] }, []), { unexplained: [], stale: [] });
});

test('checks API source files that changed, once each, whether or not a test sits beside them', () => {
  const onDisk = new Set(['api/src/money.ts', 'api/src/budgets/spending.ts']);
  const changed = ['api/src/money.ts', 'api/test/money.test.ts', 'api/src/money.ts', 'api/src/gone.ts', 'api/prisma/schema.prisma', 'api/src/budgets/spending.ts', 'web/src/lib/money.ts'];

  assert.deepEqual(apiFilesToCheck(changed, (path) => onDisk.has(path)), ['api/src/budgets/spending.ts', 'api/src/money.ts']);
});

test('runs the test beside a page logic file, stopping at the first failure', () => {
  assert.deepEqual(testCommandOf('web/src/lib/food-hero.ts', {}), ['pnpm', '--filter', 'web', 'exec', 'vitest', 'run', '--bail', '1', 'src/lib/food-hero.test.ts']);
});

test('runs the tests listed for an API file, stopping at the first failure', () => {
  const apiTests = { 'api/src/money.ts': ['test/entries.test.ts', 'test/budgets.test.ts'] };

  assert.deepEqual(testCommandOf('api/src/money.ts', apiTests), ['pnpm', '--filter', 'api', 'exec', 'vitest', 'run', '--bail', '1', 'test/entries.test.ts', 'test/budgets.test.ts']);
});

test('has no command for an API file with no tests listed, or with an empty list', () => {
  assert.equal(testCommandOf('api/src/money.ts', {}), null);
  assert.equal(testCommandOf('api/src/money.ts', { 'api/src/money.ts': [] }), null);
});

test('does not call an explanation stale when its change is only missed sometimes, as with a guard that needs two requests to collide', () => {
  const explained = [
    { change: 'locked.length === 0 → false', why: 'race guard', sometimes: true },
    { change: 'a === null → false', why: 'narrowing only' },
  ];
  const tried = ['locked.length === 0 → false', 'a === null → false'];

  assert.deepEqual(judge({ unguarded: [], tried }, explained), { unexplained: [], stale: ['a === null → false'] });
  assert.deepEqual(judge({ unguarded: tried, tried }, explained), { unexplained: [], stale: [] });
});

test('calls a sometimes explanation stale once its condition is gone from the file', () => {
  const explained = [{ change: 'locked.length === 0 → false', why: 'race guard', sometimes: true }];

  assert.deepEqual(judge({ unguarded: [], tried: ['count === 0 → false'] }, explained), { unexplained: [], stale: ['locked.length === 0 → false'] });
});
