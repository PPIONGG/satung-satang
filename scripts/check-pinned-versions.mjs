// Every dependency is pinned to one exact version, so installs are repeatable.
// Tools such as the shadcn CLI write ranges like ^1.2.3; this fails `pnpm lint` when one slips in.
// Usage: node scripts/check-pinned-versions.mjs [package.json ...]  (defaults to the workspace's three)
import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length === 0) files.push('package.json', 'api/package.json', 'web/package.json');

const EXACT = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/;
const problems = [];
for (const file of files) {
  const pkg = JSON.parse(readFileSync(file, 'utf8'));
  for (const field of ['dependencies', 'devDependencies', 'optionalDependencies', 'peerDependencies']) {
    for (const [name, version] of Object.entries(pkg[field] ?? {})) {
      if (!EXACT.test(version)) problems.push(`${file} ${field}: ${name}@${version}`);
    }
  }
}

if (problems.length > 0) {
  console.error('Dependencies must be pinned to an exact version (e.g. 1.2.3, not ^1.2.3):');
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}
