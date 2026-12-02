import { describe, expect, it } from 'vitest';
import type { Entry, HouseholdMember } from './api';
import { todaysEntriesOf } from './todays-entries';

const first: HouseholdMember = { id: 'member-1', displayName: 'สมาชิก 1' };
const second: HouseholdMember = { id: 'member-2', displayName: 'สมาชิก 2' };
const TODAY = '2026-12-02';

function entry(id: string, fields: Partial<Entry>): Entry {
  return {
    id,
    type: 'EXPENSE',
    date: TODAY,
    title: id,
    note: null,
    totalSatang: 10000,
    category: null,
    splitMethod: 'SOLO',
    mealKind: null,
    shares: [],
    owner: null,
    createdBy: first,
    createdAt: '2026-12-02T03:00:00.000Z',
    updatedBy: first,
    updatedAt: '2026-12-02T03:00:00.000Z',
    ...fields,
  };
}

const soloLunch = entry('solo-lunch', { shares: [{ member: first, amountSatang: 10000 }] });
const sharedDinner = entry('shared-dinner', {
  splitMethod: 'HALF',
  shares: [
    { member: first, amountSatang: 5000 },
    { member: second, amountSatang: 5000 },
  ],
});
const partnerSalary = entry('partner-salary', { type: 'INCOME', splitMethod: null, owner: second });
const yesterdaysCoffee = entry('yesterdays-coffee', { date: '2026-12-01', shares: [{ member: first, amountSatang: 6000 }] });

const entries = [soloLunch, sharedDinner, partnerSalary, yesterdaysCoffee];

describe('todaysEntriesOf', () => {
  it('keeps the entries dated today that belong to the member, by share or by owner', () => {
    expect(todaysEntriesOf(entries, first.id, TODAY).map((row) => row.id)).toEqual(['solo-lunch', 'shared-dinner']);
    expect(todaysEntriesOf(entries, second.id, TODAY).map((row) => row.id)).toEqual(['shared-dinner', 'partner-salary']);
  });

  it('has nothing for a day without entries', () => {
    expect(todaysEntriesOf(entries, first.id, '2026-12-03')).toEqual([]);
  });
});
