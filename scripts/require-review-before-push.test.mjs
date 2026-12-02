import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { beforeEach, test } from 'node:test';

const HOOK = resolve('.claude/hooks/require-review-before-push.mjs');
let clone;

function git(...args) {
  return execFileSync('git', ['-C', clone, ...args], { encoding: 'utf8' }).trim();
}

function commit(message) {
  writeFileSync(join(clone, 'notes.md'), `${message}\n`);
  git('add', '-A');
  git('commit', '-q', '-m', message);
}

function hookAnswer(command) {
  const result = spawnSync('node', [HOOK], {
    cwd: clone,
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
  });
  return { status: result.status, message: result.stderr };
}

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'review-before-push-'));
  const origin = join(root, 'origin.git');
  clone = join(root, 'clone');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['clone', '-q', origin, clone]);
  git('config', 'user.email', 'test@example.invalid');
  git('config', 'user.name', 'test');
  git('checkout', '-q', '-b', 'main');
  commit('first');
  git('push', '-q', '-u', 'origin', 'main');
});

test('blocks a push whose newest commit has no Review-findings trailer', () => {
  commit('feat: something new');

  const answer = hookAnswer('git push origin main');

  assert.equal(answer.status, 2);
  assert.match(answer.message, /code-review/);
  assert.match(answer.message, /Review-findings/);
});

test('lets a reviewed push through', () => {
  commit('feat: something new');
  commit('fix: address review\n\nReview-findings: 3');

  assert.equal(hookAnswer('git push origin main').status, 0);
});

test('lets a push through when a review found nothing', () => {
  commit('feat: something new\n\nReview-findings: 0');

  assert.equal(hookAnswer('git push').status, 0);
});

test('spots a push chained after other commands', () => {
  commit('feat: something new');

  assert.equal(hookAnswer('pnpm lint && git push origin main 2>&1 | tail -1').status, 2);
});

test('ignores commands that do not push', () => {
  commit('feat: something new');

  assert.equal(hookAnswer('git status && git log --oneline -3').status, 0);
});

test('ignores git push written inside a heredoc body such as a commit message', () => {
  commit('feat: something new');

  assert.equal(hookAnswer("git commit -q -F - <<'EOF'\nchore: explain why we git push later\nEOF").status, 0);
});

test('lets a push through when nothing is waiting to be pushed', () => {
  assert.equal(hookAnswer('git push origin main').status, 0);
});

test('spots a push with git options before the subcommand', () => {
  commit('feat: something new');

  assert.equal(hookAnswer('git -c push.default=current push').status, 2);
  assert.equal(hookAnswer(`git -C ${clone} push origin main`).status, 2);
});

test('blocks the push when it cannot tell what is unpushed', () => {
  git('remote', 'remove', 'origin');
  commit('feat: something new');

  const answer = hookAnswer('git push');

  assert.equal(answer.status, 2);
  assert.match(answer.message, /could not tell/);
});

test('blocks a Review-findings line that a blank line keeps out of the trailers, on any unpushed commit', () => {
  commit('feat: something new\n\nReview-findings: 4\n\nCo-Authored-By: Someone <someone@example.invalid>');
  commit('fix: address review\n\nReview-findings: 0\nCo-Authored-By: Someone <someone@example.invalid>');

  const answer = hookAnswer('git push origin main');

  assert.equal(answer.status, 2);
  assert.match(answer.message, /not a trailer/);
  assert.match(answer.message, /feat: something new/);
});

test('blocks the newest commit when its only Review-findings line is outside the trailers', () => {
  commit('feat: something new\n\nReview-findings: 2\n\nCo-Authored-By: Someone <someone@example.invalid>');

  const answer = hookAnswer('git push origin main');

  assert.equal(answer.status, 2);
  assert.match(answer.message, /not a trailer/);
});

test('blocks a misplaced count however its key is capitalised', () => {
  commit('feat: something new\n\nreview-findings: 1\n\nCo-Authored-By: Someone <someone@example.invalid>');

  const answer = hookAnswer('git push origin main');

  assert.equal(answer.status, 2);
  assert.match(answer.message, /not a trailer/);
});

test('lets through an older commit that only mentions Review-findings in a sentence', () => {
  commit('docs: explain the hook\n\nReview-findings: lines go with the other trailers.');
  commit('fix: address review\n\nReview-findings: 0');

  assert.equal(hookAnswer('git push origin main').status, 0);
});
