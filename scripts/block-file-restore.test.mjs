import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { resolve } from 'node:path';
import { test } from 'node:test';

const HOOK = resolve('.claude/hooks/block-file-restore.mjs');

function blocks(command) {
  const result = spawnSync('node', [HOOK], {
    input: JSON.stringify({ tool_name: 'Bash', tool_input: { command } }),
    encoding: 'utf8',
  });
  return result.status === 2;
}

test('blocks commands that throw away edits in the working tree', () => {
  assert.equal(blocks('git checkout -- web/src/app/page.tsx'), true);
  assert.equal(blocks('git checkout .'), true);
  assert.equal(blocks('git restore web/src/app/page.tsx'), true);
  assert.equal(blocks('git restore --staged --worktree web/src/app/page.tsx'), true);
});

test('blocks them wherever they sit in a chain or a pipe', () => {
  assert.equal(blocks('pnpm lint && git checkout -- api/src/main.ts'), true);
  assert.equal(blocks('echo y | git restore api/src/main.ts'), true);
});

test('lets through unstaging and switching branches', () => {
  assert.equal(blocks('git restore --staged web/src/app/page.tsx'), false);
  assert.equal(blocks('git checkout -q -b feature'), false);
});

test('ignores the words inside a heredoc body such as a commit message', () => {
  assert.equal(blocks("git commit -F - <<'EOF'\nfix: stop using git checkout -- for undo\nEOF"), false);
});
