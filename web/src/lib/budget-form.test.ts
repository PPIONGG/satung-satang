import { describe, expect, it } from 'vitest';
import { budgetMembersOf, categoriesToBudget } from './budget-form';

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
