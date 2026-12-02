import { execFileSync } from 'node:child_process';
import { waitForStatus } from './wait-for-status.mjs';

const HOST = 'satung-vps';
const APP_DIR = '/srv/satung-satang';
const COMPOSE = 'docker compose -f docker-compose.prod.yml';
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

console.log(onVps('systemctl start satung-backup.service && ls -t /srv/backups/satung | head -1'));
onVps(`cd ${APP_DIR} && git pull --ff-only --quiet && test "$(git rev-parse HEAD)" = ${head}`);
onVps(`cd ${APP_DIR} && ${COMPOSE} up -d --build --quiet-pull 2>&1 | tail -3`);

const domain = onVps("grep '^SATUNG_DOMAIN=' /srv/proxy/.env | cut -d= -f2");
const statusOf = (path) => onVps(`curl -s -o /dev/null -w '%{http_code}' https://${domain}${path}`);
const untilAnswers = (path, expected) =>
  waitForStatus({ read: () => statusOf(path), expected, attempts: 15, pause: () => run('sleep', ['2']) });
const login = untilAnswers('/login', '200');
const apiWithoutSession = untilAnswers('/api/status', '401');
console.log(onVps(`cd ${APP_DIR} && ${COMPOSE} ps --format '{{.Service}} {{.Status}}'`));
console.log(onVps(`cd ${APP_DIR} && ${COMPOSE} logs --tail 20 api | grep -iE 'migration|listening|error' | tail -3`));
if (login !== '200' || apiWithoutSession !== '401') {
  stop(`after deploy /login answered ${login} and /api/status without a session answered ${apiWithoutSession} (expected 200 and 401).`);
}
console.log(`deployed ${head.slice(0, 7)}: /login 200, /api/status 401 without a session`);
