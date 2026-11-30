import { cookies } from 'next/headers';
import { type ApiResult, toResult } from './api-result';
import { apiUrl, SESSION_COOKIE } from './api-url';

/**
 * GET from the API inside a Server Component, carrying the visitor's session
 * cookie. Never throws: failures come back as `ok: false` with a Thai message.
 * A 401 means "not logged in"; callers redirect to /login on it.
 */
export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  try {
    const res = await fetch(apiUrl() + path, {
      headers: token ? { cookie: `${SESSION_COOKIE}=${token}` } : {},
      cache: 'no-store',
    });
    return await toResult<T>(res);
  } catch {
    return { ok: false, status: 0, message: 'เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง' };
  }
}

export interface Member {
  id: string;
  username: string;
  displayName: string;
}

export interface SystemStatus {
  database: { status: 'ok'; version: string };
  now: string;
  today: string;
}
