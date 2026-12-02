import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const HOST = 'satung-vps';
const APP_DIR = '/srv/satung-satang';
const checkOnly = process.argv.includes('--check');

function run(command, args) {
  return execFileSync(command, args, { encoding: 'utf8' }).trim();
}

function onVps(script) {
  return run('ssh', ['-o', 'BatchMode=yes', HOST, script]);
}

function stop(reason) {
  console.error(`deploy: ${reason}`);
  process.exit(1);
}

run('git', ['fetch', '--quiet', 'origin', 'main']);
const head = run('git', ['rev-parse', 'HEAD']);
const pushed = run('git', ['rev-parse', 'origin/main']);
if (head !== pushed) stop(`HEAD ${head.slice(0, 7)} is not origin/main ${pushed.slice(0, 7)}. Push main, or check it out, first.`);

const ci = run('gh', ['run', 'list', '--commit', head, '--workflow', 'CI', '--json', 'status,conclusion', '--jq', '.[0] // empty | "\\(.status) \\(.conclusion)"']);
if (!ci) stop(`no CI run found for ${head.slice(0, 7)}.`);
if (ci !== 'completed success') stop(`CI for ${head.slice(0, 7)} is "${ci}", not green. Wait for it or fix it.`);

const live = onVps(`cd ${APP_DIR} && git rev-parse HEAD`);
console.log(`ready: ${live.slice(0, 7)} -> ${head.slice(0, 7)}, CI green`);
if (checkOnly) process.exit(0);

try {
  execFileSync('ssh', ['-o', 'BatchMode=yes', HOST, 'bash', '-s', '--', head], {
    input: readFileSync('deploy/vps/deploy.sh'),
    stdio: ['pipe', 'inherit', 'inherit'],
  });
} catch (error) {
  process.exit(error.status ?? 1);
}
