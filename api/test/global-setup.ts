import { execSync } from 'node:child_process';
import path from 'node:path';
import { TEST_ENV } from './test-env';

export default function setup() {
  execSync('npx prisma migrate deploy', {
    cwd: path.resolve(__dirname, '..'),
    env: { ...process.env, ...TEST_ENV },
    stdio: 'pipe',
  });
}
