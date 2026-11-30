import type { CookieOptions } from 'express';

/** The cookie that carries the session token. */
export const SESSION_COOKIE = 'satung_session';

/** A session ends after 30 days without use; every use starts the 30 days again. */
export const SESSION_DAYS = 30;
export const SESSION_MS = SESSION_DAYS * 24 * 60 * 60 * 1000;

// - httpOnly: scripts in the page cannot read the token, so injected JavaScript cannot steal it.
// - secure: the browser only sends it over HTTPS (browsers treat http://localhost as secure too).
// - sameSite lax: another site cannot make a logged-in POST to the app.
export const SESSION_COOKIE_OPTIONS: CookieOptions = {
  httpOnly: true,
  secure: true,
  sameSite: 'lax',
  path: '/',
};

/** The value of cookie `name` in a Cookie request header, or undefined. */
export function readCookie(header: string | undefined, name: string): string | undefined {
  if (!header) return undefined;
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator === -1 || part.slice(0, separator).trim() !== name) continue;
    return part.slice(separator + 1).trim() || undefined;
  }
  return undefined;
}
