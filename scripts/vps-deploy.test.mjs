import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { chmodSync, copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { beforeEach, test } from 'node:test';

const DEPLOY_SCRIPT = resolve('deploy/vps/deploy.sh');
const VPS_SCRIPTS = ['deploy/vps/classify-changes.sh', 'deploy/vps/wait-for-status.sh'];
let root;
let author;
let live;
let fakeBin;
let actionsLog;

function git(dir, ...args) {
  return execFileSync('git', ['-C', dir, ...args], { encoding: 'utf8' }).trim();
}

function writeFiles(dir, files) {
  for (const [path, content] of Object.entries(files)) {
    mkdirSync(dirname(join(dir, path)), { recursive: true });
    writeFileSync(join(dir, path), content);
  }
}

function commit(files) {
  writeFiles(author, files);
  git(author, 'add', '-A');
  git(author, 'commit', '-q', '-m', 'change');
  git(author, 'push', '-q', '--force', 'origin', 'main');
  return git(author, 'rev-parse', 'HEAD');
}

function fakeCommand(name, body) {
  const path = join(fakeBin, name);
  writeFileSync(path, `#!/usr/bin/env bash\necho "${name} $*" >> "${actionsLog}"\n${body}\n`);
  chmodSync(path, 0o755);
}

function run(args, { sshCommand, loginStatus = '200', apiStatus = '401', buildFails = false, pruneFails = false, backup = 'works' } = {}) {
  const env = {
    ...process.env,
    APP_DIR: live,
    BACKUP_DIR: join(root, 'backups'),
    PROXY_ENV: join(root, 'proxy.env'),
    PAUSE_SECONDS: '0',
    PATH: `${fakeBin}:${process.env.PATH}`,
    FAKE_LOGIN_STATUS: loginStatus,
    FAKE_API_STATUS: apiStatus,
    FAKE_BUILD_FAILS: buildFails ? 'yes' : 'no',
    FAKE_PRUNE_FAILS: pruneFails ? 'yes' : 'no',
    FAKE_BACKUP: backup,
  };
  if (sshCommand === undefined) delete env.SSH_ORIGINAL_COMMAND;
  else env.SSH_ORIGINAL_COMMAND = sshCommand;
  writeFileSync(actionsLog, '');
  const result = spawnSync('bash', [DEPLOY_SCRIPT, ...args], { encoding: 'utf8', env });
  return { status: result.status, output: result.stdout + result.stderr, actions: readFileSync(actionsLog, 'utf8') };
}

const deployFromCi = (sha, options = {}) => run(['--from-ci'], { ...options, sshCommand: sha });
const deployByHand = (sha, options = {}) => run([sha], options);
const deployedCommit = () => run(['--live']).output.trim();
const rebuilt = (result) => result.actions.includes('docker compose -f docker-compose.prod.yml up');
const clearedOldBuildCache = (result) => result.actions.includes('docker builder prune -f --filter until=168h');

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'vps-deploy-'));
  const origin = join(root, 'origin.git');
  author = join(root, 'author');
  live = join(root, 'live');
  fakeBin = join(root, 'bin');
  actionsLog = join(root, 'actions.log');
  mkdirSync(fakeBin);
  mkdirSync(join(root, 'backups'));
  writeFileSync(join(root, 'backups', 'satung-1.dump'), '');
  writeFileSync(join(root, 'proxy.env'), 'SATUNG_DOMAIN=satung.example.invalid\n');
  fakeCommand(
    'systemctl',
    'case $FAKE_BACKUP in fails) exit 1 ;; leaves-nothing) exit 0 ;; *) touch "$BACKUP_DIR/satung-$RANDOM$RANDOM.dump" ;; esac',
  );
  fakeCommand(
    'docker',
    'if [[ "$*" == *" up "* && $FAKE_BUILD_FAILS == yes ]]; then exit 1; fi\nif [[ "$*" == "builder prune"* && $FAKE_PRUNE_FAILS == yes ]]; then exit 1; fi',
  );
  fakeCommand('curl', 'if [[ "${@: -1}" == */login ]]; then echo "$FAKE_LOGIN_STATUS"; else echo "$FAKE_API_STATUS"; fi');

  execFileSync('git', ['init', '-q', '--bare', '-b', 'main', origin]);
  execFileSync('git', ['clone', '-q', origin, author]);
  git(author, 'config', 'user.email', 'test@example.invalid');
  git(author, 'config', 'user.name', 'test');
  git(author, 'checkout', '-q', '-b', 'main');
  for (const script of VPS_SCRIPTS) {
    mkdirSync(dirname(join(author, script)), { recursive: true });
    copyFileSync(script, join(author, script));
  }
  commit({ 'README.md': 'first\n' });
  execFileSync('git', ['clone', '-q', origin, live]);
  writeFileSync(join(live, '.git', 'deployed-commit'), `${git(live, 'rev-parse', 'HEAD')}\n`);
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
  assert.equal(rebuilt(result), false);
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
  assert.equal(deployedCommit(), before);
});

test('moves the live checkout without rebuilding when no app files changed', () => {
  const docsOnly = commit({ 'docs/deploy.md': 'new steps\n' });

  const result = deployFromCi(docsOnly);

  assert.equal(result.status, 0);
  assert.match(result.output, /nothing rebuilt/);
  assert.equal(rebuilt(result), false);
  assert.equal(git(live, 'rev-parse', 'HEAD'), docsOnly);
  assert.equal(deployedCommit(), docsOnly);
});

test('backs up, rebuilds and records the commit once /login and /api/status answer', () => {
  const appChange = commit({ 'web/src/page.tsx': 'export {};\n' });

  const result = deployFromCi(appChange);

  assert.equal(result.status, 0, result.output);
  assert.match(result.actions, /systemctl start satung-backup.service/);
  assert.equal(rebuilt(result), true);
  assert.equal(deployedCommit(), appChange);
});

test('a deploy by hand may apply a migration', () => {
  const withMigration = commit({ 'api/prisma/migrations/20261202000000_goal/migration.sql': 'select 1;\n' });

  const result = deployByHand(withMigration);

  assert.equal(result.status, 0, result.output);
  assert.equal(rebuilt(result), true);
  assert.equal(deployedCommit(), withMigration);
});

test('a failed health check keeps the old commit recorded, so running the deploy again retries it', () => {
  const before = deployedCommit();
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const failed = deployFromCi(appChange, { apiStatus: '500' });
  const recordedAfterFailure = deployedCommit();
  const retried = deployFromCi(appChange);

  assert.equal(failed.status, 1);
  assert.match(failed.output, /\/api\/status without a session answered 500/);
  assert.equal(recordedAfterFailure, before);
  assert.equal(retried.status, 0, retried.output);
  assert.equal(rebuilt(retried), true);
  assert.equal(deployedCommit(), appChange);
});

test('a migration whose build failed by hand still stops the next CI deploy', () => {
  const withMigration = commit({ 'api/prisma/migrations/20261202000000_goal/migration.sql': 'select 1;\n' });
  const failedByHand = deployByHand(withMigration, { buildFails: true });
  const appChange = commit({ 'web/src/page.tsx': 'export {};\n' });

  const result = deployFromCi(appChange);

  assert.equal(failedByHand.status, 1);
  assert.equal(result.status, 1);
  assert.match(result.output, /adds a database migration/);
  assert.equal(rebuilt(result), false);
});

test('a docs-only commit after a failed build still rebuilds the app change underneath it', () => {
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });
  deployFromCi(appChange, { buildFails: true });
  const docsOnly = commit({ 'docs/deploy.md': 'new steps\n' });

  const result = deployFromCi(docsOnly);

  assert.equal(result.status, 0, result.output);
  assert.equal(rebuilt(result), true);
  assert.equal(deployedCommit(), docsOnly);
});

test('refuses a commit that does not build on what is live', () => {
  const deployed = commit({ 'docs/a.md': 'a\n' });
  deployFromCi(deployed);
  git(author, 'reset', '-q', '--hard', 'HEAD~1');
  const rewritten = commit({ 'docs/b.md': 'b\n' });

  const result = deployFromCi(rewritten);

  assert.equal(result.status, 1);
  assert.match(result.output, /is not an ancestor of/);
});

test('refuses to start while another deploy holds the lock', () => {
  mkdirSync(join(live, '.git', 'deploy.lock'));
  const docsOnly = commit({ 'docs/a.md': 'a\n' });

  const result = deployFromCi(docsOnly);

  assert.equal(result.status, 1);
  assert.match(result.output, /another deploy is running/);
  assert.equal(existsSync(join(live, '.git', 'deploy.lock')), true);
});

test('stops when the change classifier answers something it does not know', () => {
  writeFiles(live, { 'deploy/vps/classify-changes.sh': 'echo maybe\n' });
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const result = deployFromCi(appChange);

  assert.equal(result.status, 1);
  assert.match(result.output, /could not classify/);
  assert.equal(rebuilt(result), false);
});

test('a deploy by hand with --rebuild rebuilds even when the commit is already live', () => {
  const result = run([git(live, 'rev-parse', 'HEAD'), '--rebuild']);

  assert.equal(result.status, 0, result.output);
  assert.equal(rebuilt(result), true);
});

test('stops when the live commit was never recorded, instead of trusting the checkout', () => {
  rmSync(join(live, '.git', 'deployed-commit'));
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const result = deployFromCi(appChange);

  assert.equal(result.status, 1);
  assert.match(result.output, /deployed-commit/);
  assert.equal(rebuilt(result), false);
});

test('stops before moving the checkout when the backup fails', () => {
  const before = git(live, 'rev-parse', 'HEAD');
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const result = deployFromCi(appChange, { backup: 'fails' });

  assert.equal(result.status, 1);
  assert.equal(rebuilt(result), false);
  assert.equal(git(live, 'rev-parse', 'HEAD'), before);
});

test('stops when the backup reports success but leaves no new file', () => {
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const result = deployFromCi(appChange, { backup: 'leaves-nothing' });

  assert.equal(result.status, 1);
  assert.match(result.output, /no new file/);
  assert.equal(rebuilt(result), false);
});

test('a /login that never answers 200 fails the deploy and keeps the old commit recorded', () => {
  const before = deployedCommit();
  const appChange = commit({ 'web/src/page.tsx': 'export {};\n' });

  const result = deployFromCi(appChange, { loginStatus: '502' });

  assert.equal(result.status, 1);
  assert.match(result.output, /\/login answered 502/);
  assert.equal(deployedCommit(), before);
});

test('stops when the change classifier fails, even if it printed a known answer', () => {
  writeFiles(live, { 'deploy/vps/classify-changes.sh': 'echo none\nexit 1\n' });
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const result = deployFromCi(appChange);

  assert.equal(result.status, 1);
  assert.equal(rebuilt(result), false);
});

test('clears a lock left behind longer than any deploy can take', () => {
  const lock = join(live, '.git', 'deploy.lock');
  mkdirSync(lock);
  const twoHoursAgo = new Date(Date.now() - 2 * 60 * 60 * 1000);
  utimesSync(lock, twoHoursAgo, twoHoursAgo);
  const docsOnly = commit({ 'docs/a.md': 'a\n' });

  const result = deployFromCi(docsOnly);

  assert.equal(result.status, 0, result.output);
  assert.equal(deployedCommit(), docsOnly);
});

test('clears build cache unused for a week once a rebuild is live', () => {
  const appChange = commit({ 'web/src/page.tsx': 'export {};\n' });

  const result = deployFromCi(appChange);

  assert.equal(result.status, 0, result.output);
  assert.equal(clearedOldBuildCache(result), true);
});

test('keeps the build cache when the health check fails, so the retry builds fast', () => {
  const appChange = commit({ 'api/src/main.ts': 'export {};\n' });

  const result = deployFromCi(appChange, { apiStatus: '500' });

  assert.equal(result.status, 1);
  assert.equal(clearedOldBuildCache(result), false);
});

test('leaves the build cache alone when nothing was rebuilt', () => {
  const docsOnly = commit({ 'docs/deploy.md': 'new steps\n' });

  const result = deployFromCi(docsOnly);

  assert.equal(result.status, 0, result.output);
  assert.equal(clearedOldBuildCache(result), false);
});

test('a build cache that will not clear does not fail a deploy that is already live', () => {
  const appChange = commit({ 'web/src/page.tsx': 'export {};\n' });

  const result = deployFromCi(appChange, { pruneFails: true });

  assert.equal(result.status, 0, result.output);
  assert.match(result.output, /could not clear old build cache/);
  assert.equal(deployedCommit(), appChange);
});
