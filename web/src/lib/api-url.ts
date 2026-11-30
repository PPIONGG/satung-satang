/**
 * Where the Next.js server reaches the API. Read at request time, so the same
 * build works on a laptop (localhost) and inside Docker Compose (http://api:4000).
 */
export function apiUrl(): string {
  return process.env.API_URL ?? 'http://localhost:4000';
}

/** The cookie that carries the session. Must match SESSION_COOKIE in api/src/auth/session-cookie.ts. */
export const SESSION_COOKIE = 'satung_session';
