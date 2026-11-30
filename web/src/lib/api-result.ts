export type ApiResult<T> =
  | { ok: true; data: T }
  | { ok: false; status: number; message: string };

const UNKNOWN_ERROR = 'เกิดข้อผิดพลาด ลองใหม่อีกครั้ง';

export async function toResult<T>(res: Response): Promise<ApiResult<T>> {
  const body = await res.json().catch(() => undefined);
  if (res.ok) return { ok: true, data: body as T };
  return {
    ok: false,
    status: res.status,
    message: typeof body?.message === 'string' ? body.message : UNKNOWN_ERROR,
  };
}
