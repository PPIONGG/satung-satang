import { ApiError } from '../api-error';

const NEW_PASSWORD_MIN_LENGTH = 8;
const NEW_PASSWORD_MAX_LENGTH = 128;

export function requireAcceptableNewPassword(newPassword: string): void {
  const length = Array.from(newPassword).length;
  if (length < NEW_PASSWORD_MIN_LENGTH) {
    throw new ApiError(400, 'PASSWORD_TOO_SHORT', `รหัสผ่านใหม่ต้องยาวอย่างน้อย ${NEW_PASSWORD_MIN_LENGTH} ตัวอักษร`);
  }
  if (length > NEW_PASSWORD_MAX_LENGTH) {
    throw new ApiError(400, 'PASSWORD_TOO_LONG', `รหัสผ่านใหม่ยาวได้ไม่เกิน ${NEW_PASSWORD_MAX_LENGTH} ตัวอักษร`);
  }
}
