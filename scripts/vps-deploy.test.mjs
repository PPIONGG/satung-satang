import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { copyFileSync, mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { beforeEach, test } from 'node:test';

const DEPLOY_SCRIPT = resolve('deploy/vps/deploy.sh');
let author;
let live;

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

function commit(files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(author, path)), { recursive: true });
    writeFileSync(join(author, path), content);
  }
  git(author, 'add', '-A');
  git(author, 'commit', '-q', '-m', 'change');
  git(author, 'push', '-q', 'origin', 'main');
  return git(author, 'rev-parse', 'HEAD');
}

function run(args, sshCommand) {
  const env = { ...process.env, APP_DIR: live };
  if (sshCommand === undefined) delete env.SSH_ORIGINAL_COMMAND;
  else env.SSH_ORIGINAL_COMMAND = sshCommand;
  const result = spawnSync('bash', [DEPLOY_SCRIPT, ...args], { encoding: 'utf8', env });
  return { status: result.status, output: result.stdout + result.stderr };
}

function deployByHand(sha) {
  return run([sha], undefined);
}

function deployFromCi(command) {
  return run(['--from-ci'], command);
}

beforeEach(() => {
  const root = mkdtempSync(join(tmpdir(), 'vps-deploy-'));
  const origin = join(root, 'origin.git');
  author = join(root, 'author');
  live = join(root, 'live');
  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['clone', '-q', origin, author]);
  git(author, 'config', 'user.email', 'test@example.invalid');
  git(author, 'config', 'user.name', 'test');
  git(author, 'checkout', '-q', '-b', 'main');
  mkdirSync(join(author, 'deploy/vps'), { recursive: true });
  copyFileSync('deploy/vps/classify-changes.sh', join(author, 'deploy/vps/classify-changes.sh'));
  commit({ 'README.md': 'first\n' });
  execFileSync('git', ['clone', '-q', origin, live]);
});

test('refuses anything from CI that is not a full commit SHA', () => {
  const result = deployFromCi('whoami');

  assert.equal(result.status, 1);
  assert.match(result.output, /expected a full commit SHA/);
});

test('does nothing when the commit is already live', () => {
  const result = deployFromCi(git(live, 'rev-parse', 'HEAD'));

  assert.equal(result.status, 0);
  assert.match(result.output, /already live/);
});

test('leaves an older commit for the newer one to deploy', () => {
  const older = commit({ 'docs/a.md': 'a\n' });
  commit({ 'docs/b.md': 'b\n' });

  const result = deployFromCi(older);

  assert.equal(result.status, 0);
  assert.match(result.output, /no longer the tip of main/);
});

test('stops a CI deploy that adds a migration and leaves the live checkout where it was', () => {
  const before = git(live, 'rev-parse', 'HEAD');
  const withMigration = commit({ 'api/prisma/migrations/20261202000000_goal/migration.sql': 'select 1;\n' });

  const result = deployFromCi(withMigration);

  assert.equal(result.status, 1);
  assert.match(result.output, /adds a database migration/);
  assert.equal(git(live, 'rev-parse', 'HEAD'), before);
});

test('moves the live checkout without rebuilding when no app files changed', () => {
  const docsOnly = commit({ 'docs/deploy.md': 'new steps\n' });

  const result = deployFromCi(docsOnly);

  assert.equal(result.status, 0);
  assert.match(result.output, /nothing rebuilt/);
  assert.equal(git(live, 'rev-parse', 'HEAD'), docsOnly);
});

test('a deploy by hand reads the commit from its argument, not from SSH', () => {
  const docsOnly = commit({ 'docs/backup.md': 'new steps\n' });

  const result = deployByHand(docsOnly);

  assert.equal(result.status, 0);
  assert.equal(git(live, 'rev-parse', 'HEAD'), docsOnly);
});
