import { type ApiResult, toResult } from './api-result';

/** Thai message for when the browser cannot reach the app at all, e.g. offline (ADR 0005). */
const OFFLINE = 'เชื่อมต่ออินเทอร์เน็ตไม่ได้ ตรวจสอบสัญญาณแล้วลองใหม่';

/**
 * Call the API from the browser through the web's own /api path (see src/proxy.ts),
 * so the session cookie goes along. Bodies are always JSON: the API accepts nothing
 * else (ADR 0008). Never throws.
 */
export async function callApi<T>(method: 'GET' | 'POST', path: string, body?: unknown): Promise<ApiResult<T>> {
  try {
    const res = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? {} : { 'content-type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
      cache: 'no-store',
    });
    return await toResult<T>(res);
  } catch {
    return { ok: false, status: 0, message: OFFLINE };
  }
}
