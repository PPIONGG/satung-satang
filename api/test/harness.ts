import { createApp } from '../src/app.factory';
import type { Clock } from '../src/clock';
import { TEST_ENV } from './test-env';

export interface TestApp {
  baseUrl: string;
  close(): Promise<void>;
}

export interface Reply<T = any> {
  status: number;
  body: T;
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
  const address = app.getHttpServer().address();
  return {
    baseUrl: `http://127.0.0.1:${address.port}`,
    async close() {
      await app.close();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete process.env[key];
        else process.env[key] = value;
      }
    },
  };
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
}

export function client(baseUrl: string) {
  return {
    async get<T = any>(path: string): Promise<Reply<T>> {
      const res = await fetch(baseUrl + path);
      const text = await res.text();
      return { status: res.status, body: text ? JSON.parse(text) : undefined };
    },
  };
}
