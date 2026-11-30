/**
 * Where the Next.js server reaches the API. Read at request time, so the same
 * build works on a laptop (localhost) and inside Docker Compose (http://api:4000).
 */
function apiUrl(): string {
  return process.env.API_URL ?? 'http://localhost:4000';
}

type DatabaseStatus = { status: 'ok'; version: string } | { status: 'down' };

export type SystemStatus =
  | { reachable: true; database: DatabaseStatus; now: string; today: string }
  | { reachable: false };

/**
 * GET /status from the API. Never throws: an API that cannot be reached, or that
 * answers with something other than a status, counts as unreachable.
 */
export async function fetchStatus(): Promise<SystemStatus> {
  try {
    // A 503 still carries a JSON body that says the database is down.
    const res = await fetch(`${apiUrl()}/status`, { cache: 'no-store' });
    const body = await res.json();
    const database = body?.database?.status;
    if (database !== 'ok' && database !== 'down') return { reachable: false };
    return { reachable: true, database: body.database, now: body.now, today: body.today };
  } catch {
    return { reachable: false };
  }
}
