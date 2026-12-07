import { PrismaClient } from '@prisma/client';
import { describe, expect, it } from 'vitest';
import { TEST_DATABASE_LOCK_KEY } from './test-database-lock';
import { TEST_ENV } from './test-env';

describe('ฐานข้อมูลของเทสต์', () => {
  it('is reached by address rather than by the name localhost, which Prisma sometimes takes over five seconds to connect to', () => {
    const { hostname } = new URL(TEST_ENV.DATABASE_URL);

    expect(hostname, 'TEST_DATABASE_URL should use 127.0.0.1 instead of localhost').not.toBe('localhost');
  });

  it('is held by this test run, so a second run on the same database waits instead of wiping rows under it', async () => {
    const secondRun = new PrismaClient({ datasourceUrl: TEST_ENV.DATABASE_URL });
    try {
      const [{ taken }] = await secondRun.$queryRaw<{ taken: boolean }[]>`SELECT pg_try_advisory_lock(${TEST_DATABASE_LOCK_KEY}) AS taken`;

      expect(taken).toBe(false);
    } finally {
      await secondRun.$disconnect();
    }
  });
});
