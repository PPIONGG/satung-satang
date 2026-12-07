import assert from 'node:assert/strict';
import { test } from 'node:test';
import { dayBefore, mealsOf, previewTarget } from './preview-seed.mjs';

const DATES = ['2026-11-27', '2026-11-28', '2026-11-29', '2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03'];

function launchWith(databaseUrl) {
  return { configurations: [{ name: 'preview-web' }, { name: 'preview-api', env: { DATABASE_URL: databaseUrl, PORT: '4100' } }] };
}

test('records nothing after today, since the API refuses a date in the future', () => {
  const meals = mealsOf(DATES, '2026-11-30');

  assert.equal(meals.some((meal) => meal.date > '2026-11-30'), false);
  assert.equal(meals.filter((meal) => meal.date === '2026-11-30').length, 2);
});

test('leaves a day without food, puts a day far over, and uses amounts with satang', () => {
  const meals = mealsOf(DATES, '2026-12-03');

  assert.equal(meals.some((meal) => meal.date === '2026-11-29'), false);
  assert.equal(meals.find((meal) => meal.date === '2026-11-30').amount, '1360');
  assert.equal(meals.some((meal) => meal.amount.includes('.')), true);
});

test('records nothing for today when today is outside the dates', () => {
  assert.equal(mealsOf(DATES, '2026-12-25').some((meal) => meal.date === '2026-12-25'), false);
});

test('steps back over the start of a month', () => {
  assert.equal(dayBefore('2026-12-01'), '2026-11-30');
  assert.equal(dayBefore('2026-11-27'), '2026-11-26');
});

test('takes the database and the API address of the preview from the launch file', () => {
  assert.deepEqual(previewTarget(launchWith('postgresql://someone@127.0.0.1:5434/satung_preview')), {
    databaseUrl: 'postgresql://someone@127.0.0.1:5434/satung_preview',
    apiUrl: 'http://localhost:4100',
  });
});

test('refuses a database whose name does not end in _preview, because seeding wipes it', () => {
  assert.throws(() => previewTarget(launchWith('postgresql://someone@127.0.0.1:5434/satung')), /_preview/);
});
