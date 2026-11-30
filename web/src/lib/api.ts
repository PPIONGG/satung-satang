import { cookies } from 'next/headers';
import { type ApiResult, toResult } from './api-result';
import { apiUrl } from './api-url';

export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const visitorCookies = (await cookies()).toString();
  try {
    const res = await fetch(apiUrl() + path, {
      headers: visitorCookies ? { cookie: visitorCookies } : {},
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
