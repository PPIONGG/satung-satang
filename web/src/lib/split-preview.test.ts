import { describe, expect, it } from 'vitest';
import { customSharesGap, missingSplitStep, previewShares, type SplitDraft, splitRequestOf } from './split-preview';

const ME = { id: 'me', displayName: 'สมาชิก 1' };
const PARTNER = { id: 'partner', displayName: 'สมาชิก 2' };
const MEMBERS = [ME, PARTNER];

function split(fields: Partial<SplitDraft>): SplitDraft {
  return { splitMethod: 'SOLO', soloMemberId: ME.id, customShares: {}, ...fields };
}

describe('previewShares', () => {
  it('gives the whole amount to the one member a solo split names', () => {
    expect(previewShares(split({ soloMemberId: PARTNER.id }), '120.50', MEMBERS, ME.id)).toEqual([{ member: PARTNER, satang: 12050 }]);
  });

  it('halves an even amount equally', () => {
    expect(previewShares(split({ splitMethod: 'HALF' }), '300', MEMBERS, ME.id)).toEqual([
      { member: ME, satang: 15000 },
      { member: PARTNER, satang: 15000 },
    ]);
  });

  it('gives the odd satang of a half to the member who records', () => {
    expect(previewShares(split({ splitMethod: 'HALF' }), '100.01', MEMBERS, PARTNER.id)).toEqual([
      { member: ME, satang: 5000 },
      { member: PARTNER, satang: 5001 },
    ]);
  });

  it('shows no halves while the amount is not money yet', () => {
    expect(previewShares(split({ splitMethod: 'HALF' }), '', MEMBERS, ME.id)).toEqual([
      { member: ME, satang: null },
      { member: PARTNER, satang: null },
    ]);
  });

  it('reads each custom share as typed, and a share not typed yet as nothing', () => {
    expect(previewShares(split({ splitMethod: 'CUSTOM', customShares: { [ME.id]: '70.25' } }), '100', MEMBERS, ME.id)).toEqual([
      { member: ME, satang: 7025 },
      { member: PARTNER, satang: null },
    ]);
  });
});

describe('customSharesGap', () => {
  const shares = (mine: number | null, theirs: number | null) => [
    { member: ME, satang: mine },
    { member: PARTNER, satang: theirs },
  ];

  it('is what is still left of the total amount', () => {
    expect(customSharesGap(shares(7000, 2000), '100')).toBe(1000);
  });

  it('is zero when the shares add up to the total amount', () => {
    expect(customSharesGap(shares(7000, 3000), '100')).toBe(0);
  });

  it('is negative when the shares go over the total amount', () => {
    expect(customSharesGap(shares(7000, 4000), '100')).toBe(-1000);
  });

  it('is unknown while the total amount is not money', () => {
    expect(customSharesGap(shares(7000, 3000), 'ร้อย')).toBeNull();
  });

  it('is unknown while a share is not money', () => {
    expect(customSharesGap(shares(7000, null), '100')).toBeNull();
  });
});

describe('missingSplitStep', () => {
  const custom = (customShares: Record<string, string>) => split({ splitMethod: 'CUSTOM', customShares });
  const stepOf = (draft: SplitDraft, amount: string) => missingSplitStep(draft, previewShares(draft, amount, MEMBERS, ME.id), amount);

  it('asks for nothing of a solo split', () => {
    expect(stepOf(split({}), '100')).toBeNull();
  });

  it('asks for nothing of a half that leaves each member something', () => {
    expect(stepOf(split({ splitMethod: 'HALF' }), '0.02')).toBeNull();
  });

  it('refuses a half of a single satang, which leaves one member nothing', () => {
    expect(stepOf(split({ splitMethod: 'HALF' }), '0.01')).toBe('ยอดเต็มน้อยเกินกว่าจะแบ่งสองคน');
  });

  it('does not refuse a solo split of a single satang', () => {
    expect(missingSplitStep(split({}), [{ member: ME, satang: 0 }], '0.01')).toBeNull();
  });

  it('asks for the custom share of every member, and does not count spaces as a share', () => {
    expect(stepOf(custom({ [ME.id]: '70', [PARTNER.id]: '  ' }), '100')).toBe('ใส่ส่วนแบ่งของแต่ละคนก่อน');
    expect(stepOf(custom({ [ME.id]: '70' }), '100')).toBe('ใส่ส่วนแบ่งของแต่ละคนก่อน');
  });

  it('refuses a custom share of zero', () => {
    expect(stepOf(custom({ [ME.id]: '100', [PARTNER.id]: '0' }), '100')).toBe('ส่วนแบ่งของแต่ละคนต้องเป็นจำนวนเงินที่มากกว่าศูนย์');
  });

  it('refuses a custom share that is not money', () => {
    expect(stepOf(custom({ [ME.id]: '70', [PARTNER.id]: 'สามสิบ' }), '100')).toBe('ส่วนแบ่งของแต่ละคนต้องเป็นจำนวนเงินที่มากกว่าศูนย์');
  });

  it('refuses custom shares that do not add up to the total amount', () => {
    expect(stepOf(custom({ [ME.id]: '70', [PARTNER.id]: '20' }), '100')).toBe('ส่วนแบ่งรวมกันต้องเท่ากับยอดเต็ม');
  });

  it('asks for nothing once the custom shares add up to the total amount', () => {
    expect(stepOf(custom({ [ME.id]: '70', [PARTNER.id]: '30' }), '100')).toBeNull();
  });
});

describe('splitRequestOf', () => {
  it('sends who a solo split belongs to', () => {
    const draft = split({ soloMemberId: PARTNER.id });

    expect(splitRequestOf(draft, previewShares(draft, '100', MEMBERS, ME.id))).toEqual({ splitMethod: 'SOLO', soloMemberId: PARTNER.id });
  });

  it('sends only the split method of a half, leaving the shares to the API', () => {
    const draft = split({ splitMethod: 'HALF' });

    expect(splitRequestOf(draft, previewShares(draft, '100', MEMBERS, ME.id))).toEqual({ splitMethod: 'HALF' });
  });

  it('sends the custom share of each member as typed', () => {
    const draft = split({ splitMethod: 'CUSTOM', customShares: { [ME.id]: '70', [PARTNER.id]: '30' } });

    expect(splitRequestOf(draft, previewShares(draft, '100', MEMBERS, ME.id))).toEqual({
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: ME.id, amount: '70' },
        { memberId: PARTNER.id, amount: '30' },
      ],
    });
  });
});
