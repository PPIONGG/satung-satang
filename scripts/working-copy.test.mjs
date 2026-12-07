import assert from 'node:assert/strict';
import { execFileSync, spawnSync } from 'node:child_process';
import { existsSync, lstatSync, mkdirSync, mkdtempSync, readFileSync, readlinkSync, realpathSync, rmSync, symlinkSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { makeWorkingCopy, pathInside, repoRootOf } from './working-copy.mjs';

function repoWith(files) {
  const root = realpathSync(mkdtempSync(join(tmpdir(), 'working-copy-test-')));
  execFileSync('git', ['init', '-q'], { cwd: root });
  for (const [path, text] of Object.entries(files)) {
    mkdirSync(join(root, path, '..'), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  return root;
}

function commitAll(root) {
  execFileSync('git', ['add', '-A'], { cwd: root });
  execFileSync('git', ['-c', 'user.name=test', '-c', 'user.email=test@example.invalid', 'commit', '-q', '-m', 'start'], { cwd: root });
}

test('copies committed files, uncommitted edits and new files that are not ignored', (t) => {
  const root = repoWith({ 'api/src/a.ts': 'committed', 'web/src/lib/b.ts': 'committed', '.gitignore': 'node_modules\n*.log\n' });
  commitAll(root);
  writeFileSync(join(root, 'api/src/a.ts'), 'edited, not committed');
  writeFileSync(join(root, 'api/src/new.ts'), 'new, not added');
  writeFileSync(join(root, 'debug.log'), 'ignored');
  const copy = makeWorkingCopy(root);
  t.after(() => [root, copy].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  assert.equal(readFileSync(join(copy, 'api/src/a.ts'), 'utf8'), 'edited, not committed');
  assert.equal(readFileSync(join(copy, 'api/src/new.ts'), 'utf8'), 'new, not added');
  assert.equal(readFileSync(join(copy, 'web/src/lib/b.ts'), 'utf8'), 'committed');
  assert.equal(existsSync(join(copy, 'debug.log')), false);
  assert.notEqual(copy, root);
});

test('leaves out a file that was deleted but not committed', (t) => {
  const root = repoWith({ 'a.ts': 'stays', 'gone.ts': 'deleted' });
  commitAll(root);
  rmSync(join(root, 'gone.ts'));
  const copy = makeWorkingCopy(root);
  t.after(() => [root, copy].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  assert.equal(existsSync(join(copy, 'a.ts')), true);
  assert.equal(existsSync(join(copy, 'gone.ts')), false);
});

test('links the installed packages of the root and of each workspace instead of copying them', (t) => {
  const root = repoWith({ 'package.json': '{}', 'api/package.json': '{}', 'docs/readme.md': 'no packages here', '.gitignore': 'node_modules\n' });
  commitAll(root);
  mkdirSync(join(root, 'node_modules/left-pad'), { recursive: true });
  mkdirSync(join(root, 'api/node_modules/vitest'), { recursive: true });
  const copy = makeWorkingCopy(root);
  t.after(() => [root, copy].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  assert.equal(lstatSync(join(copy, 'node_modules')).isSymbolicLink(), true);
  assert.equal(realpathSync(join(copy, 'api/node_modules')), join(root, 'api/node_modules'));
  assert.equal(existsSync(join(copy, 'docs/node_modules')), false);
});

test('changing the copy leaves the files it was made from alone', (t) => {
  const root = repoWith({ 'a.ts': 'original' });
  commitAll(root);
  const copy = makeWorkingCopy(root);
  t.after(() => [root, copy].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  writeFileSync(join(copy, 'a.ts'), 'changed in the copy');

  assert.equal(readFileSync(join(root, 'a.ts'), 'utf8'), 'original');
});

test('entering the copy moves to the same folder inside it, tells pnpm not to reinstall, and removes the copy on exit', (t) => {
  const root = repoWith({ 'api/src/a.ts': 'committed' });
  commitAll(root);
  t.after(() => rmSync(root, { recursive: true, force: true }));
  const module = fileURLToPath(new URL('./working-copy.mjs', import.meta.url));
  const program = [
    `const { enterWorkingCopy } = await import(${JSON.stringify(module)});`,
    `const { root, copy } = enterWorkingCopy(${JSON.stringify(root)});`,
    'console.log(JSON.stringify({ root, copy, cwd: process.cwd(), verify: process.env.pnpm_config_verify_deps_before_run }));',
  ].join('\n');

  const run = spawnSync('node', ['--input-type=module', '-e', program], { cwd: join(root, 'api'), encoding: 'utf8' });
  const entered = JSON.parse(run.stdout);

  assert.equal(entered.root, root);
  assert.equal(entered.cwd, join(entered.copy, 'api'));
  assert.equal(entered.verify, 'false');
  assert.equal(existsSync(entered.copy), false);
});

test('finds the repo a folder belongs to, and none for a folder outside any repo', (t) => {
  const root = repoWith({ 'api/src/a.ts': 'committed' });
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'working-copy-outside-')));
  t.after(() => [root, outside].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  assert.equal(repoRootOf(join(root, 'api')), root);
  assert.equal(repoRootOf(outside), null);
});

test('names a path by where it sits inside the repo, however it was written', (t) => {
  const root = repoWith({ 'api/src/a.ts': 'committed' });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.equal(pathInside(root, 'api/src/a.ts', root), join('api', 'src', 'a.ts'));
  assert.equal(pathInside(root, join(root, 'api/src/a.ts'), root), join('api', 'src', 'a.ts'));
  assert.equal(pathInside(root, '../src/a.ts', join(root, 'api', 'src')), join('api', 'src', 'a.ts'));
  assert.equal(pathInside(root, 'api/src/not-written-yet.ts', root), join('api', 'src', 'not-written-yet.ts'));
});

test('has no name for a path outside the repo, or for the repo folder itself', (t) => {
  const root = repoWith({ 'a.ts': 'committed' });
  t.after(() => rmSync(root, { recursive: true, force: true }));

  assert.equal(pathInside(root, '../elsewhere.ts', root), null);
  assert.equal(pathInside(root, join(tmpdir(), 'elsewhere.ts'), root), null);
  assert.equal(pathInside(root, '.', root), null);
});

test('keeps a link that is checked in as the same link, so writing through it stays inside the copy', (t) => {
  const root = repoWith({ 'real.ts': 'target' });
  symlinkSync('real.ts', join(root, 'link.ts'));
  commitAll(root);
  const copy = makeWorkingCopy(root);
  t.after(() => [root, copy].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  assert.equal(readlinkSync(join(copy, 'link.ts')), 'real.ts');
  assert.equal(realpathSync(join(copy, 'link.ts')), join(copy, 'real.ts'));
});

test('leaves out a repo nested inside the repo, which git lists as a folder', (t) => {
  const root = repoWith({ 'a.ts': 'committed' });
  commitAll(root);
  mkdirSync(join(root, 'nested'));
  execFileSync('git', ['init', '-q'], { cwd: join(root, 'nested') });
  writeFileSync(join(root, 'nested/b.ts'), 'belongs to the nested repo');
  commitAll(join(root, 'nested'));
  const copy = makeWorkingCopy(root);
  t.after(() => [root, copy].forEach((dir) => rmSync(dir, { recursive: true, force: true })));

  assert.equal(readFileSync(join(copy, 'a.ts'), 'utf8'), 'committed');
  assert.equal(existsSync(join(copy, 'nested')), false);
});

test('entering the copy from a folder outside the repo moves to the top of the copy', (t) => {
  const root = repoWith({ 'api/src/a.ts': 'committed' });
  commitAll(root);
  const outside = realpathSync(mkdtempSync(join(tmpdir(), 'working-copy-outside-')));
  t.after(() => [root, outside].forEach((dir) => rmSync(dir, { recursive: true, force: true })));
  const module = fileURLToPath(new URL('./working-copy.mjs', import.meta.url));
  const program = [
    `const { enterWorkingCopy } = await import(${JSON.stringify(module)});`,
    `const { copy } = enterWorkingCopy(${JSON.stringify(root)});`,
    'console.log(JSON.stringify({ copy, cwd: process.cwd() }));',
  ].join('\n');

  const run = spawnSync('node', ['--input-type=module', '-e', program], { cwd: outside, encoding: 'utf8' });
  const entered = JSON.parse(run.stdout);

  assert.equal(entered.cwd, entered.copy);
});
