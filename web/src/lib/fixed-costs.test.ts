import { describe, expect, it } from 'vitest';
import type { RecurringEntry } from './api';
import {
  categoryChoicesKeeping,
  isSameDraft,
  missingRecurringEntryStep,
  recurringEntriesByStopped,
  recurringEntryDraftOf,
  recurringEntryLabelOf,
  splitSummaryOf,
} from './fixed-costs';

const ME = { id: 'me', displayName: 'สมาชิก 1', slot: 1 as const };
const PARTNER = { id: 'partner', displayName: 'สมาชิก 2', slot: 2 as const };

type SplitOfRecurringEntry = Pick<RecurringEntry, 'splitMethod' | 'shares'>;

describe('splitSummaryOf', () => {
  it('names the split method of a halved recurring entry', () => {
    const halved: SplitOfRecurringEntry = {
      splitMethod: 'HALF',
      shares: [
        { member: ME, amountSatang: 600000 },
        { member: PARTNER, amountSatang: 600000 },
      ],
    };

    expect(splitSummaryOf(halved)).toBe('หารครึ่ง');
  });

  it('names the split method of a recurring entry with custom shares', () => {
    const custom: SplitOfRecurringEntry = {
      splitMethod: 'CUSTOM',
      shares: [
        { member: ME, amountSatang: 70000 },
        { member: PARTNER, amountSatang: 30000 },
      ],
    };

    expect(splitSummaryOf(custom)).toBe('กำหนดเอง');
  });

  it('says whose it is when one member shares it alone', () => {
    const solo: SplitOfRecurringEntry = { splitMethod: 'SOLO', shares: [{ member: PARTNER, amountSatang: 150000 }] };

    expect(splitSummaryOf(solo)).toBe('ของสมาชิก 2คนเดียว');
  });

  it('falls back to the split method when a solo recurring entry has lost its share', () => {
    expect(splitSummaryOf({ splitMethod: 'SOLO', shares: [] })).toBe('คนเดียว');
  });
});

describe('missingRecurringEntryStep', () => {
  const filled = { amount: '12000', categoryId: 'housing', title: 'ค่าคอนโดสมมุติ' };

  it('asks for nothing when the amount, category and title are filled', () => {
    expect(missingRecurringEntryStep(filled)).toBeNull();
  });

  it('asks for the amount first', () => {
    expect(missingRecurringEntryStep({ amount: '  ', categoryId: '', title: '' })).toBe('ใส่จำนวนเงินก่อน');
  });

  it('asks for the category once the amount is in', () => {
    expect(missingRecurringEntryStep({ ...filled, categoryId: '', title: '' })).toBe('เลือกหมวดก่อน');
  });

  it('asks for the title last, and does not count spaces as a title', () => {
    expect(missingRecurringEntryStep({ ...filled, title: '   ' })).toBe('ใส่ชื่อรายการประจำก่อน');
  });
});

function recurringEntry(fields: Partial<RecurringEntry>): RecurringEntry {
  return {
    id: 'condo',
    title: 'ค่าคอนโดสมมุติ',
    totalSatang: 1200050,
    category: { id: 'housing', name: 'ที่พัก' },
    splitMethod: 'HALF',
    stopped: false,
    createdBy: { id: ME.id, displayName: ME.displayName },
    shares: [
      { member: ME, amountSatang: 600025 },
      { member: PARTNER, amountSatang: 600025 },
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
      split: { splitMethod: 'HALF', soloMemberId: ME.id, customShares: { [ME.id]: '6000.25', [PARTNER.id]: '6000.25' } },
    });
  });

  it('picks the one member who shares a solo recurring entry, not the member who added it', () => {
    const solo = recurringEntry({ splitMethod: 'SOLO', shares: [{ member: PARTNER, amountSatang: 1200050 }] });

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

  it.each([
    ['the amount', { amount: '13000' }],
    ['the category', { categoryId: 'services' }],
    ['the title', { title: 'ค่าคอนโดขึ้นราคาสมมุติ' }],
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
    const solo = recurringEntry({ splitMethod: 'SOLO', shares: [{ member: PARTNER, amountSatang: 1200050 }] });

    expect(recurringEntryLabelOf(solo)).toBe('แก้ไข ค่าคอนโดสมมุติ ฿12,000.50, ที่พัก, ของสมาชิก 2คนเดียว');
  });
});
