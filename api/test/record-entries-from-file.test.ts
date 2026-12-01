import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { seedDefaultCategories } from '../src/categories/seed-default-categories';
import { createMember } from '../src/members/create-member';
import { type PlannedEntry, recordPlannedEntries } from '../src/entries/record-entries-from-file';
import { MEMBER, PARTNER } from './fixtures';
import { resetDatabase, startTestApp, type TestApp } from './harness';

const NOW = new Date('2026-12-01T05:00:00.000Z');
let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());
beforeEach(async () => {
  await resetDatabase(t.db);
  await seedDefaultCategories(t.db);
  await createMember(t.db, MEMBER);
  await createMember(t.db, PARTNER);
  await t.db.category.create({ data: { kind: 'INCOME', name: 'เงินเดือน', sortOrder: 0 } });
});

const HOUSEHOLD_PLAN: PlannedEntry[] = [
  { by: 'member1', date: '2026-11-27', title: 'หมูกระทะสมมุติ', category: 'อาหารและเครื่องดื่ม', mealKind: 'MAIN_MEAL', amount: '856', split: 'HALF' },
  { by: 'member1', date: '2026-11-28', title: 'ขนมสมมุติ', category: 'อาหารและเครื่องดื่ม', mealKind: 'SNACK_AND_DRINK', amount: '77', split: { member1: '27', member2: '50' } },
  { by: 'member2', date: '2026-11-27', type: 'INCOME', title: 'เงินเดือนสมมุติ', category: 'เงินเดือน', amount: '27929' },
  { by: 'member2', date: '2026-11-30', type: 'LOAN_OUT', title: 'ให้ยืมสมมุติ', amount: '1000' },
  { by: 'member2', date: '2026-12-01', title: 'ข้าวเที่ยงสมมุติ', category: 'อาหารและเครื่องดื่ม', mealKind: 'MAIN_MEAL', amount: '60' },
];

function sharesByUsername(entry: { shares: { member: { displayName: string }; amountSatang: number }[] }) {
  return Object.fromEntries(entry.shares.map((share) => [share.member.displayName, share.amountSatang]));
}

describe('บันทึกรายการจากไฟล์บนเครื่อง server', () => {
  it('checks every row with the API rules but writes nothing on a dry run', async () => {
    const result = await recordPlannedEntries(t.db, HOUSEHOLD_PLAN, { apply: false, now: NOW });

    expect(result.map((entry) => entry.title)).toEqual(HOUSEHOLD_PLAN.map((row) => row.title));
    expect(await t.db.entry.count()).toBe(0);
  });

  it('records each row as the member named in it, with the split the row asks for', async () => {
    const recorded = await recordPlannedEntries(t.db, HOUSEHOLD_PLAN, { apply: true, now: NOW });

    expect(await t.db.entry.count()).toBe(5);
    const [halves, custom, income, loan, solo] = recorded;
    expect(sharesByUsername(halves)).toEqual({ 'สมาชิก 1': 42800, 'สมาชิก 2': 42800 });
    expect(sharesByUsername(custom)).toEqual({ 'สมาชิก 1': 2700, 'สมาชิก 2': 5000 });
    expect(income).toMatchObject({ type: 'INCOME', totalSatang: 2792900, owner: { displayName: 'สมาชิก 2' } });
    expect(loan).toMatchObject({ type: 'LOAN_OUT', category: null, owner: { displayName: 'สมาชิก 2' } });
    expect(solo).toMatchObject({ createdBy: { displayName: 'สมาชิก 2' }, mealKind: 'MAIN_MEAL' });
    expect(sharesByUsername(solo)).toEqual({ 'สมาชิก 2': 6000 });
  });

  it('stops at a bad row, names it, and leaves the database untouched even when applying', async () => {
    const plan: PlannedEntry[] = [
      HOUSEHOLD_PLAN[0],
      { by: 'member1', date: '2026-12-05', title: 'ของวันพรุ่งนี้สมมุติ', category: 'อาหารและเครื่องดื่ม', mealKind: 'MAIN_MEAL', amount: '50' },
    ];

    await expect(recordPlannedEntries(t.db, plan, { apply: true, now: NOW })).rejects.toThrow(
      'แถวที่ 2 (ของวันพรุ่งนี้สมมุติ): วันที่ต้องไม่เกินวันนี้',
    );
    expect(await t.db.entry.count()).toBe(0);
  });

  it('refuses a row whose member or category does not exist', async () => {
    await expect(
      recordPlannedEntries(t.db, [{ ...HOUSEHOLD_PLAN[0], by: 'nobody' }], { apply: false, now: NOW }),
    ).rejects.toThrow('แถวที่ 1 (หมูกระทะสมมุติ): ไม่พบสมาชิก nobody');
    await expect(
      recordPlannedEntries(t.db, [{ ...HOUSEHOLD_PLAN[0], category: 'หมวดที่ไม่มี' }], { apply: false, now: NOW }),
    ).rejects.toThrow('แถวที่ 1 (หมูกระทะสมมุติ): ไม่พบหมวด หมวดที่ไม่มี');
  });
});
