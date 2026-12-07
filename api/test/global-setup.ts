import { execSync } from 'node:child_process';
import path from 'node:path';
import { holdTestDatabase } from './test-database-lock';
import { TEST_ENV } from './test-env';

export default async function setup() {
  const release = await holdTestDatabase(TEST_ENV.DATABASE_URL, (message) => console.warn(message));
  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, ...TEST_ENV },
    stdio: 'pipe',
  });
  return release;
}
