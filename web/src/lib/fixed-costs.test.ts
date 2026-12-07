import { describe, expect, it } from 'vitest';
import type { RecurringEntry } from './api';
import { missingRecurringEntryStep, splitSummaryOf } from './fixed-costs';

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
