import { describe, expect, it } from 'vitest';
import { ownerIdsOf } from './entry-owners';

const first = { id: 'member-1', displayName: 'สมาชิก 1' };
const second = { id: 'member-2', displayName: 'สมาชิก 2' };

describe('ownerIdsOf', () => {
  it('names the owner of an entry without shares', () => {
    expect(ownerIdsOf({ owner: second, shares: [] })).toEqual(['member-2']);
  });

  it('names every member with a share of an expense', () => {
    expect(
      ownerIdsOf({
        owner: null,
        shares: [
          { member: first, amountSatang: 5000 },
          { member: second, amountSatang: 5000 },
        ],
      }),
    ).toEqual(['member-1', 'member-2']);
  });
});
