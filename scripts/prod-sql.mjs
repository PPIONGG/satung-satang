import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const sql = readFileSync(0, 'utf8');
if (!sql.trim()) {
  console.error('ใช้: pnpm prod:sql < query.sql   (อ่านอย่างเดียว เขียนฐานข้อมูลไม่ได้)');
  process.exit(1);
}

const readOnlyPsql = [
  'cd /srv/satung-satang &&',
  'docker compose -f docker-compose.prod.yml exec -T',
  "-e PGOPTIONS='-c default_transaction_read_only=on'",
  'db psql -U satung -d satung -v ON_ERROR_STOP=1',
].join(' ');

try {
  process.stdout.write(execFileSync('ssh', ['-o', 'BatchMode=yes', 'satung-vps', readOnlyPsql], { input: sql, encoding: 'utf8' }));
} catch (error) {
  process.exitCode = 1;
  if (error.stdout) process.stdout.write(error.stdout);
}
