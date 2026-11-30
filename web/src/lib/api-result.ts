/** What a call to the API gives back. Failures carry a Thai message for the screen. */
export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };

/** Message for an API error reply that carries no Thai message of its own. */
const UNKNOWN_ERROR = 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';

/** Turn an API reply into an ApiResult, using the API's own Thai message when it sends one. */
export async function toResult<T>(res: Response): Promise<ApiResult<T>> {
  const body = await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, data: body as T };
  return {
    ok: false,
    status: res.status,
    message: typeof body?.message === 'string' ? body.message : UNKNOWN_ERROR,
  };
}
