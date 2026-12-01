import { type Category, type CategoryKind, MealKind, type PrismaClient } from '@prisma/client';
import { ApiError } from '../api-error';
import { isFoodAndDrinks } from '../categories/default-categories';
import { calendarDateOf, storedDateOf } from '../thai-time';

const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;
export const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_TITLE_LENGTH = 100;
const MAX_NOTE_LENGTH = 500;
const BROKEN_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

function isStorableText(text: string): boolean {
  return !text.includes('\u0000') && !BROKEN_SURROGATE.test(text);
}

export function parseCalendarDate(raw: unknown): string {
  if (typeof raw !== 'string' || !isRealCalendarDate(raw)) throw new ApiError(400, 'INVALID_DATE', 'วันที่ไม่ถูกต้อง');
  return raw;
}

export function parseEntryDate(raw: unknown, today: string): string {
  if (raw === undefined) return today;
  const date = parseCalendarDate(raw);
  if (date > today) throw new ApiError(400, 'DATE_IN_FUTURE', 'วันที่ต้องไม่เกินวันนี้');
  return date;
}

function isRealCalendarDate(text: string): boolean {
  if (!CALENDAR_DATE.test(text)) return false;
  const stored = storedDateOf(text);
  return !Number.isNaN(stored.getTime()) && calendarDateOf(stored) === text;
}

export function parseTitle(raw: unknown): string {
  const title = typeof raw === 'string' ? raw.trim() : '';
  if (!title) throw new ApiError(400, 'TITLE_REQUIRED', 'กรอกชื่อรายการ');
  if (!isStorableText(title)) throw new ApiError(400, 'INVALID_TITLE', 'ชื่อรายการมีอักขระที่ใช้ไม่ได้');
  if (title.length > MAX_TITLE_LENGTH) {
    throw new ApiError(400, 'TITLE_TOO_LONG', `ชื่อรายการยาวได้ไม่เกิน ${MAX_TITLE_LENGTH} ตัวอักษร`);
  }
  return title;
}

export function parseNote(raw: unknown): string | null {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string' || !isStorableText(raw)) throw new ApiError(400, 'INVALID_NOTE', 'หมายเหตุไม่ถูกต้อง');
  const note = raw.trim();
  if (note.length > MAX_NOTE_LENGTH) {
    throw new ApiError(400, 'NOTE_TOO_LONG', `หมายเหตุยาวได้ไม่เกิน ${MAX_NOTE_LENGTH} ตัวอักษร`);
  }
  return note || null;
}

const WRONG_CATEGORY_KIND: Record<CategoryKind, { code: string; message: string }> = {
  EXPENSE: { code: 'CATEGORY_NOT_EXPENSE', message: 'เลือกหมวดของรายจ่าย' },
  INCOME: { code: 'CATEGORY_NOT_INCOME', message: 'เลือกหมวดของรายรับ' },
};

export async function findCategory(
  db: Pick<PrismaClient, 'category'>,
  kind: CategoryKind,
  raw: unknown,
  keptCategoryId: string | null,
): Promise<Category> {
  if (raw === undefined || raw === null || raw === '') throw new ApiError(400, 'CATEGORY_REQUIRED', 'เลือกหมวด');
  const category = typeof raw === 'string' && UUID.test(raw) ? await db.category.findUnique({ where: { id: raw } }) : null;
  if (!category) throw new ApiError(400, 'CATEGORY_NOT_FOUND', 'ไม่พบหมวดนี้ เลือกหมวดใหม่');
  if (category.kind !== kind) {
    throw new ApiError(400, WRONG_CATEGORY_KIND[kind].code, WRONG_CATEGORY_KIND[kind].message);
  }
  if (category.hidden && category.id !== keptCategoryId) throw new ApiError(400, 'CATEGORY_HIDDEN', 'หมวดนี้ถูกซ่อนแล้ว เลือกหมวดอื่น');
  return category;
}

export function refuseMealKind(raw: unknown): null {
  if (raw === undefined || raw === null) return null;
  throw new ApiError(400, 'MEAL_KIND_NOT_ALLOWED', 'ชนิดค่ากินใช้ได้กับหมวดอาหารและเครื่องดื่มเท่านั้น');
}

export function parseMealKind(raw: unknown, category: Category): MealKind | null {
  if (!isFoodAndDrinks(category)) return refuseMealKind(raw);
  if (raw === undefined || raw === null || raw === '') throw new ApiError(400, 'MEAL_KIND_REQUIRED', 'เลือกชนิดค่ากิน');
  const mealKind = Object.values(MealKind).find((kind) => kind === raw);
  if (mealKind === undefined) throw new ApiError(400, 'INVALID_MEAL_KIND', 'ไม่รู้จักชนิดค่ากินนี้');
  return mealKind;
}
