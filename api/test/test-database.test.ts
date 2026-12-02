import { describe, expect, it } from 'vitest';
import { TEST_ENV } from './test-env';

describe('ฐานข้อมูลของเทสต์', () => {
  it('is reached by address rather than by the name localhost, which Prisma sometimes takes over five seconds to connect to', () => {
    const { hostname } = new URL(TEST_ENV.DATABASE_URL);

    expect(hostname, 'TEST_DATABASE_URL should use 127.0.0.1 instead of localhost').not.toBe('localhost');
  });
});
