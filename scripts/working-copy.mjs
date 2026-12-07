import { execFileSync } from 'node:child_process';
import { cpSync, existsSync, lstatSync, mkdirSync, mkdtempSync, readdirSync, realpathSync, rmSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, isAbsolute, join, relative, resolve } from 'node:path';

const PACKAGES = 'node_modules';
const KEEPS_PNPM_FROM_REINSTALLING = 'pnpm_config_verify_deps_before_run';

function git(root, ...args) {
  return execFileSync('git', args, { cwd: root, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, stdio: ['ignore', 'pipe', 'ignore'] });
}

function filesOf(root) {
  return git(root, 'ls-files', '--cached', '--others', '--exclude-standard', '-z')
    .split('\0')
    .filter((path) => path !== '' && isFileOrLink(join(root, path)));
}

function isFileOrLink(path) {
  return lstatSync(path, { throwIfNoEntry: false })?.isDirectory() === false;
}

function foldersWithPackages(root) {
  const workspaces = readdirSync(root, { withFileTypes: true })
    .filter((entry) => entry.isDirectory() && entry.name !== PACKAGES)
    .map((entry) => entry.name);
  return ['', ...workspaces].filter((folder) => existsSync(join(root, folder, PACKAGES)));
}

function emptyCopyFolder() {
  return realpathSync(mkdtempSync(join(tmpdir(), 'satung-working-copy-')));
}

function fill(copy, root) {
  for (const path of filesOf(root)) {
    mkdirSync(dirname(join(copy, path)), { recursive: true });
    cpSync(join(root, path), join(copy, path), { verbatimSymlinks: true });
  }
  for (const folder of foldersWithPackages(root)) {
    mkdirSync(join(copy, folder), { recursive: true });
    symlinkSync(join(root, folder, PACKAGES), join(copy, folder, PACKAGES), 'dir');
  }
}

export function makeWorkingCopy(root) {
  const copy = emptyCopyFolder();
  fill(copy, root);
  return copy;
}

export function repoRootOf(folder) {
  try {
    return realpathSync(git(folder, 'rev-parse', '--show-toplevel').trim());
  } catch {
    return null;
  }
}

export function pathInside(root, path, from = process.cwd()) {
  const absolute = resolve(from, path);
  const real = existsSync(absolute) ? realpathSync(absolute) : absolute;
  const inside = relative(root, real);
  return inside === '' || inside.startsWith('..') || isAbsolute(inside) ? null : inside;
}

export function enterWorkingCopy(root) {
  const here = pathInside(root, '.') ?? '';
  const copy = emptyCopyFolder();
  process.on('exit', () => rmSync(copy, { recursive: true, force: true }));
  fill(copy, root);
  process.env[KEEPS_PNPM_FROM_REINSTALLING] = 'false';
  process.chdir(join(copy, here));
  return { root, copy };
}
