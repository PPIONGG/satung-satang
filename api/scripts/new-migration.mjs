import { execFileSync } from 'node:child_process';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { URL } from 'node:url';

const name = process.argv[2];
if (!name || !/^[a-z0-9_]+$/.test(name)) {
  console.error('ใช้: pnpm --filter api db:new-migration <ชื่อแบบ_snake_case>');
  process.exit(1);
}
if (!process.env.DATABASE_URL) {
  console.error('ไม่พบ DATABASE_URL ให้คัดลอก api/.env.example เป็น api/.env ก่อน');
  process.exit(1);
}

const prismaCli = join(dirname(createRequire(import.meta.url).resolve('prisma/package.json')), 'build', 'index.js');
const scratchDatabase = `satung_new_migration_${process.pid}`;
const scratchUrl = new URL(process.env.DATABASE_URL);
scratchUrl.pathname = `/${scratchDatabase}`;
const maintenanceUrl = new URL(process.env.DATABASE_URL);
maintenanceUrl.pathname = '/postgres';

function prisma(args, options) {
  execFileSync(process.execPath, [prismaCli, ...args], { stdio: 'inherit', ...options });
}

try {
  prisma(['migrate', 'dev', '--create-only', '--skip-generate', '--name', name], {
    env: { ...process.env, DATABASE_URL: scratchUrl.href },
  });
} finally {
  prisma(['db', 'execute', '--url', maintenanceUrl.href, '--stdin'], {
    input: `DROP DATABASE IF EXISTS "${scratchDatabase}" WITH (FORCE);`,
    stdio: ['pipe', 'inherit', 'inherit'],
  });
}
