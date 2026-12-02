import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waitForStatus } from './wait-for-status.mjs';

function answersInTurn(...statuses) {
  const asked = [];
  return {
    asked,
    read: () => {
      const status = statuses[Math.min(asked.length, statuses.length - 1)];
      asked.push(status);
      return status;
    },
  };
}

test('keeps asking while the API is still starting and returns the expected status once it answers', () => {
  const server = answersInTurn('500', '500', '401');
  let pauses = 0;

  const status = waitForStatus({ read: server.read, expected: '401', attempts: 15, pause: () => pauses++ });

  assert.equal(status, '401');
  assert.deepEqual(server.asked, ['500', '500', '401']);
  assert.equal(pauses, 2);
});

test('gives up after the last attempt and returns the last status it saw', () => {
  const server = answersInTurn('500');
  let pauses = 0;

  const status = waitForStatus({ read: server.read, expected: '401', attempts: 4, pause: () => pauses++ });

  assert.equal(status, '500');
  assert.equal(server.asked.length, 4);
  assert.equal(pauses, 3);
});

test('does not pause when the first answer is already the expected one', () => {
  const server = answersInTurn('200');
  let pauses = 0;

  const status = waitForStatus({ read: server.read, expected: '200', attempts: 15, pause: () => pauses++ });

  assert.equal(status, '200');
  assert.equal(server.asked.length, 1);
  assert.equal(pauses, 0);
});
