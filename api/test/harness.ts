import type { AddressInfo } from 'node:net';
import { PrismaClient } from '@prisma/client';
import { createApp } from '../src/app.factory';
import type { Clock } from '../src/clock';
import { TEST_ENV } from './test-env';

export interface TestApp {
  baseUrl: string;
  /** Direct database access for test set-up only, never for checking results. */
  db: PrismaClient;
  close(): Promise<void>;
}

export interface Reply<T = any> {
  status: number;
  body: T;
  /** Raw Set-Cookie headers of the reply. */
  setCookies: string[];
}

/**
 * Start the real app on a random port, connected to the real test database.
 * `env` overrides single variables, e.g. to point at a database that is not there.
 * The environment is put back on close, so overrides never leak into later tests.
 */
export async function startTestApp(
  options: { clock?: Clock; env?: Record<string, string> } = {},
): Promise<TestApp> {
  const overrides = { ...TEST_ENV, ...options.env };
  const previous = Object.fromEntries(Object.keys(overrides).map((key) => [key, process.env[key]]));
  Object.assign(process.env, overrides);

  const app = await createApp({ clock: options.clock });
  await app.listen(0, '127.0.0.1');
  const { port } = app.getHttpServer().address() as AddressInfo;
  const db = new PrismaClient({ datasourceUrl: TEST_ENV.DATABASE_URL });
  return {
    baseUrl: `http://127.0.0.1:${port}`,
    db,
    async close() {
      await db.$disconnect();
      await app.close();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
}

/** Empty every table so each test starts from nothing. */
export async function resetDatabase(db: PrismaClient): Promise<void> {
  const rows = await db.$queryRaw<{ tablename: string }[]>`
    SELECT tablename FROM pg_tables
    WHERE schemaname = 'public' AND tablename <> '_prisma_migrations'`;
  if (rows.length === 0) return;
  const tables = rows.map((r) => `"${r.tablename}"`).join(', ');
  await db.$executeRawUnsafe(`TRUNCATE ${tables} RESTART IDENTITY CASCADE`);
}

/** A clock that stands still until the test moves it. */
export class TestClock implements Clock {
  constructor(private current: Date) {}

  now(): Date {
    return new Date(this.current);
  }

  set(to: Date): void {
    this.current = new Date(to);
  }

  advanceDays(days: number): void {
    this.current = new Date(this.current.getTime() + days * 24 * 60 * 60 * 1000);
  }
}

/**
 * An HTTP client that keeps cookies the way a browser would: it stores what
 * Set-Cookie gives it, drops a cookie set with Max-Age=0, and sends the rest back.
 */
export function client(baseUrl: string) {
  const jar = new Map<string, string>();

  function remember(setCookies: string[]) {
    for (const header of setCookies) {
      const [pair, ...attributes] = header.split(';');
      const separator = pair.indexOf('=');
      const name = pair.slice(0, separator).trim();
      const value = pair.slice(separator + 1).trim();
      const expired = attributes.some((a) => /^\s*max-age=0\s*$/i.test(a));
      if (expired || value === '') jar.delete(name);
      else jar.set(name, value);
    }
  }

  async function request<T>(method: string, path: string, body?: unknown): Promise<Reply<T>> {
    const headers: Record<string, string> = {};
    if (body !== undefined) headers['content-type'] = 'application/json';
    if (jar.size > 0) headers.cookie = [...jar].map(([n, v]) => `${n}=${v}`).join('; ');
    const res = await fetch(baseUrl + path, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const setCookies = res.headers.getSetCookie();
    remember(setCookies);
    const text = await res.text();
    return { status: res.status, body: text ? JSON.parse(text) : undefined, setCookies };
  }

  return {
    get: <T = any>(path: string) => request<T>('GET', path),
    post: <T = any>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
    /** The cookies this client would send now, e.g. to replay them from another client. */
    cookies: () => new Map(jar),
    setCookie: (name: string, value: string) => void jar.set(name, value),
  };
}
