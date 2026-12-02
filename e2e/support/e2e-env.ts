export const E2E_DATABASE_URL =
  process.env.E2E_DATABASE_URL ?? 'postgresql://satung:satung-dev@127.0.0.1:5434/satung_e2e';
export const API_PORT = Number(process.env.E2E_API_PORT ?? 4300);
export const WEB_PORT = Number(process.env.E2E_WEB_PORT ?? 3300);

export function assertBrowserTestDatabase(url: string): void {
  const name = new URL(url).pathname.slice(1);
  if (!name.endsWith('_e2e')) {
    throw new Error(`Browser tests wipe their database, so its name must end with _e2e (got "${name}")`);
  }
}
