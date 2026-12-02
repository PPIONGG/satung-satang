import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';

function serverAnswering(...statuses) {
  const dir = mkdtempSync(join(tmpdir(), 'wait-for-status-'));
  const answers = join(dir, 'answers');
  const asked = join(dir, 'asked');
  writeFileSync(answers, statuses.join('\n'));
  writeFileSync(asked, '');
  const answer = `n=$(wc -l < "${asked}"); echo x >> "${asked}"; sed -n "$((n < ${statuses.length} ? n + 1 : ${statuses.length}))p" "${answers}"`;
  return { command: ['bash', '-c', answer], timesAsked: () => readFileSync(asked, 'utf8').split('\n').filter(Boolean).length };
}

function waitForStatus(expected, attempts, command) {
  const result = spawnSync('bash', ['deploy/vps/wait-for-status.sh', expected, String(attempts), ...command], {
    encoding: 'utf8',
    env: { ...process.env, PAUSE_SECONDS: '0' },
  });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('keeps asking while the API is still starting and returns the expected status once it answers', () => {
  const server = serverAnswering('500', '500', '401');

  assert.equal(waitForStatus('401', 15, server.command), '401');
  assert.equal(server.timesAsked(), 3);
});

test('gives up after the last attempt and returns the last status it saw', () => {
  const server = serverAnswering('500');

  assert.equal(waitForStatus('401', 4, server.command), '500');
  assert.equal(server.timesAsked(), 4);
});

test('stops at the first answer when it is already the expected one', () => {
  const server = serverAnswering('200');

  assert.equal(waitForStatus('200', 15, server.command), '200');
  assert.equal(server.timesAsked(), 1);
});
