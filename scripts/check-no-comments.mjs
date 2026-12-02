import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { basename, extname } from 'node:path';
import { ALLOWED_COMMENT } from './eslint-no-comments.mjs';

const LINE_COMMENT_BY_KIND = {
  hash: /^\s*#(.*)$/,
  sql: /^\s*--(.*)$/,
  slashes: /^\s*\/\/(.*)$/,
  css: /^\s*\/\*(.*)$/,
};

function kindOf(file) {
  const name = basename(file);
  if (name === 'Dockerfile' || name === '.gitignore' || name === '.dockerignore' || name.startsWith('.env')) return 'hash';
  switch (extname(file)) {
    case '.sh':
    case '.yml':
    case '.yaml':
      return 'hash';
    case '.sql':
      return 'sql';
    case '.prisma':
    case '.mjs':
      return 'slashes';
    case '.css':
      return 'css';
    default:
      return undefined;
  }
}

const GENERATED = [/^api\/prisma\/migrations\//, /^web\/src\/components\/ui\//];
const LINTED_BY_ESLINT = [/^api\//, /^web\//];

const tracked = execFileSync('git', ['ls-files', '--cached', '--others', '--exclude-standard'], { encoding: 'utf8' })
  .split('\n')
  .filter(Boolean);

const problems = [];
for (const file of tracked) {
  const kind = kindOf(file);
  if (!kind || GENERATED.some((pattern) => pattern.test(file))) continue;
  if (kind === 'slashes' && file.endsWith('.mjs') && LINTED_BY_ESLINT.some((pattern) => pattern.test(file))) continue;
  readFileSync(file, 'utf8')
    .split('\n')
    .forEach((line, index) => {
      if (index === 0 && line.startsWith('#!')) return;
      const match = LINE_COMMENT_BY_KIND[kind].exec(line);
      if (match && !ALLOWED_COMMENT.test(match[1])) problems.push(`${file}:${index + 1}: ${line.trim()}`);
    });
}

if (problems.length > 0) {
  console.error('No comments in code or config files (CODING_STANDARDS.md "Comment"):');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
