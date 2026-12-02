import { describe, expect, it } from 'vitest';
import { budgetMembersOf, budgetRequestOf, categoriesToBudget } from './budget-form';

const travel = { id: 'c-travel', name: 'เดินทาง', requiresMealKind: false };
const shopping = { id: 'c-shopping', name: 'ช้อปปิ้ง', requiresMealKind: false };
const food = { id: 'c-food', name: 'อาหารและเครื่องดื่ม', requiresMealKind: true };

describe('หมวดที่เพิ่มงบได้', () => {
  it('offers the expense categories that have no budget yet, in the order given, leaving out food', () => {
    expect(categoriesToBudget([food, shopping, travel], [{ category: { id: 'c-travel' } }])).toEqual([shopping]);
  });

  it('offers nothing once every category has a budget', () => {
    expect(categoriesToBudget([travel], [{ category: { id: 'c-travel' } }])).toEqual([]);
  });
});

describe('งบรายคนที่ส่งไปตั้ง', () => {
  it('sends the amount of each member that was filled in, trimmed, and leaves out a member left blank', () => {
    expect(budgetMembersOf({ m1: ' 1500 ', m2: '  ', m3: '800.50' })).toEqual([
      { memberId: 'm1', amount: '1500' },
      { memberId: 'm3', amount: '800.50' },
    ]);
  });

  it('sends nothing when every member is left blank', () => {
    expect(budgetMembersOf({ m1: '', m2: '' })).toEqual([]);
  });
});

describe('คำขอตั้งงบตามแบบของงบ', () => {
  it('sends the amounts of the members filled in for a personal budget, and leaves out the household amount', () => {
    expect(budgetRequestOf({ scope: 'PERSONAL', memberAmounts: { m1: '1500', m2: '' }, householdAmount: '9000', dailyAllowanceEnabled: false })).toEqual({
      scope: 'PERSONAL',
      members: [{ memberId: 'm1', amount: '1500' }],
      dailyAllowanceEnabled: false,
    });
  });

  it('sends the household amount, trimmed, for a household budget, and leaves out the member amounts', () => {
    expect(budgetRequestOf({ scope: 'HOUSEHOLD', memberAmounts: { m1: '1500' }, householdAmount: ' 2000.50 ', dailyAllowanceEnabled: true })).toEqual({
      scope: 'HOUSEHOLD',
      amount: '2000.50',
      dailyAllowanceEnabled: true,
    });
  });

  it('has nothing to send when the amounts of the chosen kind are left blank', () => {
    expect(budgetRequestOf({ scope: 'PERSONAL', memberAmounts: { m1: ' ' }, householdAmount: '9000', dailyAllowanceEnabled: true })).toBeNull();
    expect(budgetRequestOf({ scope: 'HOUSEHOLD', memberAmounts: { m1: '1500' }, householdAmount: '  ', dailyAllowanceEnabled: true })).toBeNull();
  });
});
