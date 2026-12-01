import { ApiError } from './api-error';

const BAHT_AMOUNT = /^(\d+)(?:\.(\d{1,2}))?$/;
const MAX_SATANG = 999_999_999;

export function parseBahtAmount(raw: unknown): number {
  if (raw === undefined || raw === null || (typeof raw === 'string' && raw.trim() === '')) {
    throw new ApiError(400, 'AMOUNT_REQUIRED', 'กรอกจำนวนเงิน');
  }
  if (typeof raw !== 'string') throw invalidAmount();

  const text = raw.trim();
  if (text.startsWith('-') && BAHT_AMOUNT.test(text.slice(1))) throw notPositive();

  const match = BAHT_AMOUNT.exec(text);
  if (!match) throw invalidAmount();

  const satang = Number(match[1]) * 100 + Number((match[2] ?? '').padEnd(2, '0'));
  if (satang === 0) throw notPositive();
  if (satang > MAX_SATANG) throw new ApiError(400, 'AMOUNT_TOO_LARGE', 'จำนวนเงินต้องไม่เกิน ฿9,999,999.99');
  return satang;
}

function invalidAmount() {
  return new ApiError(400, 'INVALID_AMOUNT', 'จำนวนเงินไม่ถูกต้อง');
}

function notPositive() {
  return new ApiError(400, 'AMOUNT_NOT_POSITIVE', 'จำนวนเงินต้องมากกว่าศูนย์');
}

export function divideRoundingHalfAwayFromZero(dividend: number, divisor: number): number {
  if (divisor <= 0) throw new RangeError('divisor must be positive');
  const doubled = 2 * Math.abs(dividend) + divisor;
  const magnitude = (doubled - (doubled % (2 * divisor))) / (2 * divisor);
  return dividend < 0 ? -magnitude : magnitude;
}
