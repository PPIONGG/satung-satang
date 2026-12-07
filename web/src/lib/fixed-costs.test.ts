import { describe, expect, it } from 'vitest';
import type { FixedCostsBudget, RecurringEntry, RecurringIncome } from './api';
import {
  categoryChoicesKeeping,
  dueSummaryOf,
  recurringEntryNotesOf,
  recurringEntryRequestOf,
  isSameDraft,
  isSameIncomeDraft,
  plannedLeftoverOf,
  recurringIncomeDraftOf,
  recurringIncomeLabelOf,
  recurringIncomeNotesOf,
  recurringIncomeRequestOf,
  missingRecurringEntryStep,
  noRecurringEntriesNoteOf,
  recurringEntriesOverBudgetNotesOf,
  recurringEntriesByStopped,
  recurringEntryDraftOf,
  recurringEntryLabelOf,
  type SplitOfRecurringEntry,
  splitSummaryOf,
} from './fixed-costs';

const ME = { id: 'me', displayName: 'สมาชิก 1', slot: 1 as const };
const PARTNER = { id: 'partner', displayName: 'สมาชิก 2', slot: 2 as const };

describe('splitSummaryOf', () => {
  it('names the split method of a halved recurring entry', () => {
    const halved: SplitOfRecurringEntry = {
      splitMethod: 'HALF',
      shares: [
        { member: ME },
        { member: PARTNER },
      ],
    };

    expect(splitSummaryOf(halved)).toBe('หารครึ่ง');
  });

  it('names the split method of a recurring entry with custom shares', () => {
    const custom: SplitOfRecurringEntry = {
      splitMethod: 'CUSTOM',
      shares: [
        { member: ME },
        { member: PARTNER },
      ],
    };

    expect(splitSummaryOf(custom)).toBe('กำหนดเอง');
  });

  it('says whose it is when one member shares it alone', () => {
    const solo: SplitOfRecurringEntry = { splitMethod: 'SOLO', shares: [{ member: PARTNER }] };

    expect(splitSummaryOf(solo)).toBe('ของสมาชิก 2คนเดียว');
  });

  it('falls back to the split method when a solo recurring entry has lost its share', () => {
    expect(splitSummaryOf({ splitMethod: 'SOLO', shares: [] })).toBe('คนเดียว');
  });
});

describe('missingRecurringEntryStep', () => {
  const filled = { amount: '12000', categoryId: 'housing', title: 'ค่าคอนโดสมมุติ', frequency: 'EVERY_CYCLE' as const, dueDay: '', dueMonth: null };

  it('asks for nothing when the amount, category and title are filled', () => {
    expect(missingRecurringEntryStep(filled)).toBeNull();
  });

  it('asks for the amount first', () => {
    expect(missingRecurringEntryStep({ ...filled, amount: '  ', categoryId: '', title: '' })).toBe('ใส่จำนวนเงินก่อน');
  });

  it('asks for the category once the amount is in', () => {
    expect(missingRecurringEntryStep({ ...filled, categoryId: '', title: '' })).toBe('เลือกหมวดก่อน');
  });

  it('asks for the title, and does not count spaces as a title', () => {
    expect(missingRecurringEntryStep({ ...filled, title: '   ' })).toBe('ใส่ชื่อรายการประจำก่อน');
  });

  it.each([['1'], ['31'], [' 15 ']])('takes %s as a due day', (dueDay) => {
    expect(missingRecurringEntryStep({ ...filled, dueDay })).toBeNull();
  });

  it.each([['0'], ['32'], ['1.5'], ['ห้า'], ['-3']])('refuses %s as a due day', (dueDay) => {
    expect(missingRecurringEntryStep({ ...filled, dueDay })).toBe('วันครบกำหนดต้องเป็นวันที่ 1 ถึง 31');
  });

  it('asks for the title before it looks at the due day', () => {
    expect(missingRecurringEntryStep({ ...filled, title: '', dueDay: '40' })).toBe('ใส่ชื่อรายการประจำก่อน');
  });

  it('asks for a due day when a yearly recurring entry has a due month alone', () => {
    expect(missingRecurringEntryStep({ ...filled, frequency: 'YEARLY', dueDay: ' ', dueMonth: 3 })).toBe('ใส่วันครบกำหนดก่อนเลือกเดือน');
  });

  it('refuses a day the due month never has, and takes the last day it does have', () => {
    expect(missingRecurringEntryStep({ ...filled, frequency: 'YEARLY', dueDay: '30', dueMonth: 2 })).toBe('เดือนนี้ไม่มีวันที่นี้');
    expect(missingRecurringEntryStep({ ...filled, frequency: 'YEARLY', dueDay: '31', dueMonth: 4 })).toBe('เดือนนี้ไม่มีวันที่นี้');
    expect(missingRecurringEntryStep({ ...filled, frequency: 'YEARLY', dueDay: '29', dueMonth: 2 })).toBeNull();
    expect(missingRecurringEntryStep({ ...filled, frequency: 'YEARLY', dueDay: '30', dueMonth: 4 })).toBeNull();
  });

  it('ignores a due month left over on an every-cycle recurring entry, which is not sent', () => {
    expect(missingRecurringEntryStep({ ...filled, dueDay: '', dueMonth: 3 })).toBeNull();
    expect(missingRecurringEntryStep({ ...filled, dueDay: '31', dueMonth: 2 })).toBeNull();
  });
});

function recurringEntry(fields: Partial<RecurringEntry>): RecurringEntry {
  return {
    id: 'condo',
    title: 'ค่าคอนโดสมมุติ',
    totalSatang: 1200050,
    category: { id: 'housing', name: 'ที่พัก' },
    splitMethod: 'HALF',
    frequency: 'EVERY_CYCLE',
    dueDay: null,
    dueMonth: null,
    perCycleSatang: 1200050,
    stopped: false,
    createdBy: { id: ME.id, displayName: ME.displayName },
    shares: [
      { member: ME, amountSatang: 600025, perCycleSatang: 600025 },
      { member: PARTNER, amountSatang: 600025, perCycleSatang: 600025 },
    ],
    ...fields,
  };
}

describe('recurringEntryDraftOf', () => {
  it('fills the form with the amount in baht, the category, the title and the shares as they are', () => {
    expect(recurringEntryDraftOf(recurringEntry({}))).toEqual({
      amount: '12000.50',
      categoryId: 'housing',
      title: 'ค่าคอนโดสมมุติ',
      frequency: 'EVERY_CYCLE',
      dueDay: '',
      dueMonth: null,
      split: { splitMethod: 'HALF', soloMemberId: ME.id, customShares: { [ME.id]: '6000.25', [PARTNER.id]: '6000.25' } },
    });
  });

  it('picks the one member who shares a solo recurring entry, not the member who added it', () => {
    const solo = recurringEntry({ splitMethod: 'SOLO', shares: [{ member: PARTNER, amountSatang: 1200050, perCycleSatang: 1200050 }] });

    expect(recurringEntryDraftOf(solo).split).toEqual({ splitMethod: 'SOLO', soloMemberId: PARTNER.id, customShares: { [PARTNER.id]: '12000.50' } });
  });

  it('falls back to the member who added it when no share is left', () => {
    expect(recurringEntryDraftOf(recurringEntry({ splitMethod: 'SOLO', shares: [] })).split.soloMemberId).toBe(ME.id);
  });
});

describe('categoryChoicesKeeping', () => {
  const choices = [
    { id: 'housing', name: 'ที่พัก', requiresMealKind: false },
    { id: 'services', name: 'ค่าบริการ', requiresMealKind: false },
  ];

  it('leaves the choices alone when nothing is being edited', () => {
    expect(categoryChoicesKeeping(choices, undefined)).toEqual(choices);
  });

  it('leaves the choices alone when the kept category is already one of them', () => {
    expect(categoryChoicesKeeping(choices, { id: 'services', name: 'ค่าบริการ' })).toEqual(choices);
  });

  it('adds a hidden category the recurring entry still uses, so it can be kept', () => {
    expect(categoryChoicesKeeping(choices, { id: 'parking', name: 'ที่จอดรถ' })).toEqual([...choices, { id: 'parking', name: 'ที่จอดรถ', requiresMealKind: false }]);
  });
});

describe('recurringEntriesByStopped', () => {
  it('separates the recurring entries still in use from the stopped ones, keeping their order', () => {
    const condo = recurringEntry({ id: 'condo' });
    const gym = recurringEntry({ id: 'gym', stopped: true });
    const internet = recurringEntry({ id: 'internet' });

    expect(recurringEntriesByStopped([condo, gym, internet])).toEqual({ inUse: [condo, internet], stopped: [gym] });
  });

  it('gives two empty lists when there is no recurring entry', () => {
    expect(recurringEntriesByStopped([])).toEqual({ inUse: [], stopped: [] });
  });
});

describe('isSameDraft', () => {
  const original = recurringEntryDraftOf(recurringEntry({}));

  it('sees a draft nobody touched as the same', () => {
    expect(isSameDraft(recurringEntryDraftOf(recurringEntry({})), original)).toBe(true);
  });

  it('sees a change of the due month of a yearly recurring entry', () => {
    const yearly = { ...original, frequency: 'YEARLY' as const, dueDay: '5', dueMonth: 3 };

    expect(isSameDraft({ ...yearly, dueMonth: 4 }, yearly)).toBe(false);
    expect(isSameDraft({ ...yearly, dueMonth: null }, yearly)).toBe(false);
  });

  it('sees no change in spaces around the due day, or in a due month left over on an every-cycle recurring entry', () => {
    expect(isSameDraft({ ...original, dueDay: '  ' }, original)).toBe(true);
    expect(isSameDraft({ ...original, dueMonth: 3 }, original)).toBe(true);
  });

  it.each([
    ['the amount', { amount: '13000' }],
    ['the category', { categoryId: 'services' }],
    ['the title', { title: 'ค่าคอนโดขึ้นราคาสมมุติ' }],
    ['the frequency', { frequency: 'YEARLY' as const }],
    ['the due day', { dueDay: '5' }],
    ['the split method', { split: { ...original.split, splitMethod: 'CUSTOM' as const } }],
    ['who shares it alone', { split: { ...original.split, soloMemberId: PARTNER.id } }],
    ['a custom share', { split: { ...original.split, customShares: { ...original.split.customShares, [PARTNER.id]: '5000' } } }],
    ['a custom share that is new', { split: { ...original.split, customShares: { ...original.split.customShares, other: '1' } } }],
    ['a custom share that is gone', { split: { ...original.split, customShares: { [ME.id]: '6000.25' } } }],
  ])('sees a change of %s', (_field, change) => {
    expect(isSameDraft({ ...original, ...change }, original)).toBe(false);
  });
});

describe('recurringEntryLabelOf', () => {
  it('reads out the title, amount, category, split method and each share of a shared recurring entry', () => {
    expect(recurringEntryLabelOf(recurringEntry({}))).toBe('แก้ไข ค่าคอนโดสมมุติ ฿12,000.50, ที่พัก, หารครึ่ง, สมาชิก 1 ฿6,000.25, สมาชิก 2 ฿6,000.25');
  });

  it('leaves the shares out when one member shares it alone, since the split says whose it is', () => {
    const solo = recurringEntry({ splitMethod: 'SOLO', shares: [{ member: PARTNER, amountSatang: 1200050, perCycleSatang: 1200050 }] });

    expect(recurringEntryLabelOf(solo)).toBe('แก้ไข ค่าคอนโดสมมุติ ฿12,000.50, ที่พัก, ของสมาชิก 2คนเดียว');
  });
});

describe('recurringEntryRequestOf', () => {
  const draft = recurringEntryDraftOf(recurringEntry({}));

  it('sends the amount and title as typed, and no due day when none is typed', () => {
    expect(recurringEntryRequestOf(draft)).toEqual({
      title: 'ค่าคอนโดสมมุติ',
      amount: '12000.50',
      categoryId: 'housing',
      frequency: 'EVERY_CYCLE',
      dueDay: null,
      dueMonth: null,
    });
  });

  it('sends no due day when only spaces are typed', () => {
    expect(recurringEntryRequestOf({ ...draft, dueDay: '  ' })).toMatchObject({ dueDay: null });
  });

  it('sends the due day as a number', () => {
    expect(recurringEntryRequestOf({ ...draft, dueDay: ' 5 ' })).toMatchObject({ dueDay: 5, dueMonth: null });
  });

  it('sends the due month of a yearly recurring entry', () => {
    expect(recurringEntryRequestOf({ ...draft, frequency: 'YEARLY', dueDay: '5', dueMonth: 3 })).toMatchObject({ frequency: 'YEARLY', dueDay: 5, dueMonth: 3 });
  });

  it('drops a due month left over when the frequency is every cycle', () => {
    expect(recurringEntryRequestOf({ ...draft, dueDay: '5', dueMonth: 3 })).toMatchObject({ frequency: 'EVERY_CYCLE', dueDay: 5, dueMonth: null });
  });
});

describe('recurringEntryDraftOf with a due day', () => {
  it('fills the frequency, the due day as text and the due month', () => {
    expect(recurringEntryDraftOf(recurringEntry({ frequency: 'YEARLY', dueDay: 5, dueMonth: 3 }))).toMatchObject({ frequency: 'YEARLY', dueDay: '5', dueMonth: 3 });
  });
});

describe('dueSummaryOf', () => {
  it('says nothing when there is no due day', () => {
    expect(dueSummaryOf({ dueDay: null, dueMonth: null })).toBeNull();
  });

  it('names the day of the month when there is no month', () => {
    expect(dueSummaryOf({ dueDay: 5, dueMonth: null })).toBe('ครบกำหนดวันที่ 5');
  });

  it('names the day and the month of a yearly due date', () => {
    expect(dueSummaryOf({ dueDay: 5, dueMonth: 3 })).toBe('ครบกำหนด 5 มี.ค.');
    expect(dueSummaryOf({ dueDay: 31, dueMonth: 12 })).toBe('ครบกำหนด 31 ธ.ค.');
  });
});

describe('recurringEntryNotesOf', () => {
  it('gives the category and the split of an every-cycle recurring entry with no due day', () => {
    expect(recurringEntryNotesOf(recurringEntry({}))).toEqual(['ที่พัก', 'หารครึ่ง']);
  });

  it('adds the amount of the whole year to a yearly recurring entry, and the due date last', () => {
    const yearly = recurringEntry({ frequency: 'YEARLY', totalSatang: 179001, perCycleSatang: 14916, dueDay: 5, dueMonth: 3 });

    expect(recurringEntryNotesOf(yearly)).toEqual(['ที่พัก', 'หารครึ่ง', 'รายปี ฿1,790.01', 'ครบกำหนด 5 มี.ค.']);
  });

  it('adds the due day to an every-cycle recurring entry', () => {
    expect(recurringEntryNotesOf(recurringEntry({ dueDay: 25 }))).toEqual(['ที่พัก', 'หารครึ่ง', 'ครบกำหนดวันที่ 25']);
  });
});

describe('recurringEntryLabelOf for a yearly recurring entry', () => {
  it('reads out what it costs each cycle, then the year, the due date and each share of a cycle', () => {
    const yearly = recurringEntry({
      frequency: 'YEARLY',
      totalSatang: 179001,
      perCycleSatang: 14916,
      dueDay: 5,
      dueMonth: 3,
      shares: [
        { member: ME, amountSatang: 89501, perCycleSatang: 7458 },
        { member: PARTNER, amountSatang: 89500, perCycleSatang: 7458 },
      ],
    });

    expect(recurringEntryLabelOf(yearly)).toBe('แก้ไข ค่าคอนโดสมมุติ ฿149.16, ที่พัก, หารครึ่ง, รายปี ฿1,790.01, ครบกำหนด 5 มี.ค., สมาชิก 1 ฿74.58, สมาชิก 2 ฿74.58');
  });
});

function budget(fields: Partial<FixedCostsBudget>): FixedCostsBudget {
  return {
    category: { id: 'housing', name: 'ที่พัก' },
    scope: 'HOUSEHOLD',
    budgetSatang: 1000000,
    recurringEntriesOverBudgetSatang: null,
    members: [
      { member: ME, budgetSatang: 500000, recurringEntriesOverBudgetSatang: null },
      { member: PARTNER, budgetSatang: 500000, recurringEntriesOverBudgetSatang: null },
    ],
    recurringEntries: [],
    ...fields,
  };
}

describe('recurringEntriesOverBudgetNotesOf', () => {
  it('says nothing when the recurring entries fit in the budget', () => {
    expect(recurringEntriesOverBudgetNotesOf(budget({}))).toEqual([]);
  });

  it('tells by how much the recurring entries go over a household budget, with the word เกิน', () => {
    expect(recurringEntriesOverBudgetNotesOf(budget({ recurringEntriesOverBudgetSatang: 210050 }))).toEqual(['รายการประจำรวมกันเกินงบ ฿2,100.50']);
  });

  it('names the member whose share of the recurring entries goes over a personal budget', () => {
    const personal = budget({
      scope: 'PERSONAL',
      members: [
        { member: ME, budgetSatang: 500000, recurringEntriesOverBudgetSatang: null },
        { member: PARTNER, budgetSatang: 500000, recurringEntriesOverBudgetSatang: 100000 },
      ],
    });

    expect(recurringEntriesOverBudgetNotesOf(personal)).toEqual(['รายการประจำของสมาชิก 2เกินงบ ฿1,000']);
  });

  it('gives one note for each member who goes over', () => {
    const personal = budget({
      scope: 'PERSONAL',
      members: [
        { member: ME, budgetSatang: 500000, recurringEntriesOverBudgetSatang: 1 },
        { member: PARTNER, budgetSatang: 500000, recurringEntriesOverBudgetSatang: 100000 },
      ],
    });

    expect(recurringEntriesOverBudgetNotesOf(personal)).toEqual(['รายการประจำของสมาชิก 1เกินงบ ฿0.01', 'รายการประจำของสมาชิก 2เกินงบ ฿1,000']);
  });
});

describe('noRecurringEntriesNoteOf', () => {
  it('invites the member to add the first recurring entry when the household has none', () => {
    expect(noRecurringEntriesNoteOf({ budgets: [budget({})], recurringEntries: [] })).toBe(
      'ยังไม่มีรายการประจำ เพิ่มรายจ่ายที่เกิดซ้ำทุกรอบบัญชี เช่น ค่าที่พักหรือค่าบริการรายเดือน เพื่อดูว่ารอบหนึ่งบ้านต้องจ่ายเท่าไร',
    );
  });

  it('points to the budgets when every recurring entry is part of one', () => {
    expect(noRecurringEntriesNoteOf({ budgets: [budget({}), budget({ recurringEntries: [recurringEntry({})] })], recurringEntries: [] })).toBe(
      'รายการประจำทุกรายการอยู่ในหมวดที่มีงบ ดูได้ใต้งบของหมวดนั้น',
    );
  });

  it('says nothing when a recurring entry is listed outside the budgets', () => {
    expect(noRecurringEntriesNoteOf({ budgets: [], recurringEntries: [recurringEntry({})] })).toBeNull();
  });
});

function recurringIncome(fields: Partial<RecurringIncome>): RecurringIncome {
  return {
    id: 'pay',
    title: 'เงินเดือนสมมุติ',
    totalSatang: 3000050,
    category: { id: 'salary', name: 'เงินเดือน' },
    frequency: 'EVERY_CYCLE',
    dueDay: null,
    dueMonth: null,
    perCycleSatang: 3000050,
    stopped: false,
    createdBy: ME,
    owner: PARTNER,
    ...fields,
  };
}

describe('recurringIncomeDraftOf', () => {
  it('fills the form with the amount in baht, the category, the title, the due date and the member it belongs to', () => {
    expect(recurringIncomeDraftOf(recurringIncome({ frequency: 'YEARLY', dueDay: 15, dueMonth: 12 }))).toEqual({
      amount: '30000.50',
      categoryId: 'salary',
      title: 'เงินเดือนสมมุติ',
      frequency: 'YEARLY',
      dueDay: '15',
      dueMonth: 12,
      ownerId: PARTNER.id,
    });
  });

  it('leaves the due day empty when there is none', () => {
    expect(recurringIncomeDraftOf(recurringIncome({})).dueDay).toBe('');
  });
});

describe('recurringIncomeRequestOf', () => {
  it('sends the recurring entry as income with its owner, and no split', () => {
    const draft = { ...recurringIncomeDraftOf(recurringIncome({})), dueDay: ' 25 ' };

    expect(recurringIncomeRequestOf(draft)).toEqual({
      type: 'INCOME',
      title: 'เงินเดือนสมมุติ',
      amount: '30000.50',
      categoryId: 'salary',
      frequency: 'EVERY_CYCLE',
      dueDay: 25,
      dueMonth: null,
      ownerId: PARTNER.id,
    });
  });
});

describe('isSameIncomeDraft', () => {
  const original = recurringIncomeDraftOf(recurringIncome({}));

  it('sees a draft nobody touched as the same, whatever spaces sit around the due day', () => {
    expect(isSameIncomeDraft({ ...original, dueDay: ' ' }, original)).toBe(true);
  });

  it.each([
    ['the amount', { amount: '31000' }],
    ['the category', { categoryId: 'bonus' }],
    ['the title', { title: 'เงินเดือนใหม่สมมุติ' }],
    ['the frequency', { frequency: 'YEARLY' as const }],
    ['the due day', { dueDay: '25' }],
    ['the member it belongs to', { ownerId: ME.id }],
  ])('sees a change of %s', (_field, change) => {
    expect(isSameIncomeDraft({ ...original, ...change }, original)).toBe(false);
  });

  it('sees a change of the due month of a yearly recurring income', () => {
    const yearly = { ...original, frequency: 'YEARLY' as const, dueDay: '5', dueMonth: 3 };

    expect(isSameIncomeDraft({ ...yearly, dueMonth: 4 }, yearly)).toBe(false);
  });
});

describe('recurringIncomeNotesOf', () => {
  it('gives the category and the member it belongs to', () => {
    expect(recurringIncomeNotesOf(recurringIncome({}))).toEqual(['เงินเดือน', 'ของสมาชิก 2']);
  });

  it('adds the amount of the whole year to a yearly recurring income, and the due date last', () => {
    const yearly = recurringIncome({ frequency: 'YEARLY', totalSatang: 10000000, perCycleSatang: 833333, dueDay: 15, dueMonth: 12 });

    expect(recurringIncomeNotesOf(yearly)).toEqual(['เงินเดือน', 'ของสมาชิก 2', 'รายปี ฿100,000', 'ครบกำหนด 15 ธ.ค.']);
  });
});

describe('recurringIncomeLabelOf', () => {
  it('reads the title, what it brings in each cycle and its notes, for the button that edits it', () => {
    expect(recurringIncomeLabelOf(recurringIncome({ dueDay: 25 }))).toBe('แก้ไข เงินเดือนสมมุติ ฿30,000.50, เงินเดือน, ของสมาชิก 2, ครบกำหนดวันที่ 25');
  });
});

describe('plannedLeftoverOf', () => {
  it('has nothing to show for a member without recurring income', () => {
    expect(plannedLeftoverOf({ plannedLeftoverSatang: null })).toBeNull();
  });

  it('shows what is left of the recurring income after the fixed costs', () => {
    expect(plannedLeftoverOf({ plannedLeftoverSatang: 2100025 })).toEqual({ label: 'เหลือตามแผน', amount: '฿21,000.25', over: false });
  });

  it('counts nothing left as not below zero', () => {
    expect(plannedLeftoverOf({ plannedLeftoverSatang: 0 })).toEqual({ label: 'เหลือตามแผน', amount: '฿0', over: false });
  });

  it('says in words that the fixed costs go over the recurring income, with the amount by which they do', () => {
    expect(plannedLeftoverOf({ plannedLeftoverSatang: -200025 })).toEqual({ label: 'ค่าใช้จ่ายคงที่เกินรายรับประจำ', amount: '฿2,000.25', over: true });
  });
});

describe('recurringEntriesByStopped with recurring incomes', () => {
  it('keeps recurring incomes in use apart from stopped ones, in the order given', () => {
    const inUse = recurringIncome({ id: 'new-job' });
    const stopped = recurringIncome({ id: 'old-job', stopped: true });

    expect(recurringEntriesByStopped([stopped, inUse])).toEqual({ inUse: [inUse], stopped: [stopped] });
  });
});
