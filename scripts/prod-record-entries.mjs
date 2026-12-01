import { execFileSync } from 'node:child_process';
import { basename } from 'node:path';

const [file, ...flags] = process.argv.slice(2);
if (!file) {
  console.error('ใช้: pnpm prod:entries <ไฟล์ JSON> [--apply]   (ไม่ใส่ --apply = ตรวจอย่างเดียว ไม่เขียนฐานข้อมูล)');
  process.exit(1);
}
const apply = flags.includes('--apply');
const remoteFile = `/tmp/record-entries-${process.pid}-${basename(file)}`;
const inContainer = `/tmp/${basename(remoteFile)}`;
const compose = 'cd /srv/satung-satang && docker compose -f docker-compose.prod.yml';

function onVps(script) {
  return execFileSync('ssh', ['-o', 'BatchMode=yes', 'satung-vps', script], { encoding: 'utf8' });
}

execFileSync('scp', ['-q', file, `satung-vps:${remoteFile}`]);
try {
  if (apply) process.stdout.write(onVps('systemctl start satung-backup.service && echo "สำรองแล้ว: $(ls -t /srv/backups/satung | head -1)"'));
  onVps(`${compose} cp ${remoteFile} api:${inContainer}`);
  process.stdout.write(onVps(`${compose} exec -T api node dist/cli/record-entries.js ${inContainer}${apply ? ' --apply' : ''}`));
} catch (error) {
  process.exitCode = 1;
  if (error.stdout) process.stdout.write(error.stdout);
} finally {
  onVps(`${compose} exec -T api rm -f ${inContainer}; rm -f ${remoteFile}`);
}
