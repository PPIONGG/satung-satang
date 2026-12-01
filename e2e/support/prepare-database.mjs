import { execFileSync } from 'node:child_process';
import { PrismaClient } from '@prisma/client';

const target = new URL(process.env.DATABASE_URL);
const name = target.pathname.slice(1);
if (!name.endsWith('_e2e')) throw new Error(`Refusing to prepare "${name}": browser tests only use a database ending in _e2e`);

const maintenanceUrl = new URL(target);
maintenanceUrl.pathname = '/postgres';
const maintenance = new PrismaClient({ datasourceUrl: maintenanceUrl.toString() });
try {
  const found = await maintenance.$queryRaw`SELECT 1 FROM pg_database WHERE datname = ${name}`;
  if (found.length === 0) await maintenance.$executeRawUnsafe(`CREATE DATABASE "${name}"`);
} finally {
  await maintenance.$disconnect();
}

execFileSync('pnpm', ['exec', 'prisma', 'migrate', 'deploy', '--schema', '../api/prisma/schema.prisma'], {
  stdio: 'inherit',
});
