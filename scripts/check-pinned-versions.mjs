import { readFileSync } from 'node:fs';

const files = process.argv.slice(2);
if (files.length === 0) files.push('package.json', 'api/package.json', 'web/package.json', 'e2e/package.json');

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
