import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { test } from 'node:test';

function classify(...changedFiles) {
  const result = spawnSync('bash', ['deploy/vps/classify-changes.sh'], { input: changedFiles.join('\n'), encoding: 'utf8' });
  assert.equal(result.status, 0, result.stderr);
  return result.stdout.trim();
}

test('a new migration needs a person to deploy it, even alongside other app changes', () => {
  assert.equal(classify('web/src/app/page.tsx', 'api/prisma/migrations/20261202000000_add_goal/migration.sql'), 'migration');
});

test('changes to the API, the web app or what their images are built from need a rebuild', () => {
  for (const file of ['api/src/main.ts', 'web/src/app/page.tsx', 'api/prisma/schema.prisma', 'pnpm-lock.yaml', 'package.json', 'pnpm-workspace.yaml', 'docker-compose.prod.yml', '.dockerignore']) {
    assert.equal(classify('README.md', file), 'app', file);
  }
});

test('docs, tests outside the images, CI and local scripts need no rebuild', () => {
  assert.equal(classify('README.md', 'docs/deploy.md', '.github/workflows/ci.yml', 'e2e/tests/layout.spec.ts', 'scripts/deploy.mjs'), 'none');
});

test('a commit that changes nothing needs no rebuild', () => {
  assert.equal(classify(), 'none');
});
