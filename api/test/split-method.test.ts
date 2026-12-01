import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import { createMember } from '../src/members/create-member';
import { householdOfTwo, loggedInClient, MEMBER, PARTNER } from './fixtures';
import { client, resetDatabase, startTestApp, type TestApp } from './harness';

let t: TestApp;

beforeAll(async () => {
  t = await startTestApp();
});
afterAll(() => t.close());
beforeEach(() => resetDatabase(t.db));

async function household() {
  const { api, me, partner } = await householdOfTwo(t);
  const food = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'อาหารและเครื่องดื่ม', sortOrder: 0 } });
  const record = (fields: Record<string, unknown>) =>
    api.post('/entries', { amount: '300', categoryId: food.id, title: 'หมูกระทะ', ...fields });
  return { api, me, partner, record, categoryId: food.id };
}

describe('หารครึ่ง', () => {
  it('splits an even number of satang into two equal shares', async () => {
    const { me, partner, record } = await household();

    const reply = await record({ amount: '300', splitMethod: 'HALF' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      totalSatang: 30000,
      splitMethod: 'HALF',
      shares: [
        { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 15000 },
        { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 15000 },
      ],
    });
  });

  it('gives the odd satang to the member who recorded the expense', async () => {
    const { me, partner, record } = await household();

    const reply = await record({ amount: '100.01', splitMethod: 'HALF' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.shares).toEqual([
      { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 5001 },
      { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 5000 },
    ]);
  });

  it('gives the odd satang to the recorder when the other member of the household records', async () => {
    const { me, partner, categoryId } = await household();
    const partnerApi = client(t.baseUrl);
    await partnerApi.post('/auth/login', { username: PARTNER.username, password: PARTNER.password });

    const reply = await partnerApi.post('/entries', { amount: '0.03', categoryId, title: 'ถุงพลาสติก', splitMethod: 'HALF' });

    expect(reply.status).toBe(201);
    expect(reply.body.entry.shares).toEqual([
      { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 1 },
      { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 2 },
    ]);
  });

  it('refuses to split a single satang, which would leave one member a share of nothing', async () => {
    const { api, record } = await household();

    const reply = await record({ amount: '0.01', splitMethod: 'HALF' });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'AMOUNT_TOO_SMALL_TO_SPLIT', message: 'ยอดเต็มน้อยเกินกว่าจะแบ่งสองคน' });
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });

  it('refuses to split while the household has only one member', async () => {
    const api = await loggedInClient(t);
    const food = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'อาหารและเครื่องดื่ม', sortOrder: 0 } });

    const reply = await api.post('/entries', { amount: '300', categoryId: food.id, title: 'หมูกระทะ', splitMethod: 'HALF' });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'SPLIT_NEEDS_TWO_MEMBERS', message: 'แบ่งรายจ่ายได้เมื่อบ้านมีสมาชิกสองคน' });
  });
});

describe('บ้านที่มีสมาชิกเกินสองคน', () => {
  it.each([
    ['HALF', () => ({})],
    ['CUSTOM', (me: string, partner: string) => ({ shares: [{ memberId: me, amount: '150' }, { memberId: partner, amount: '150' }] })],
  ])('refuses a %s split, which is only defined between two members', async (splitMethod, fieldsOf) => {
    const { me, partner, record } = await household();
    await createMember(t.db, { username: 'member3', displayName: 'สมาชิก 3', password: 'fictional-pass-9012' });

    const reply = await record({ amount: '300', splitMethod, ...fieldsOf(me.id, partner.id) });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'SPLIT_NEEDS_TWO_MEMBERS', message: 'แบ่งรายจ่ายได้เมื่อบ้านมีสมาชิกสองคน' });
  });
});

describe('วิธีแบ่ง', () => {
  it.each(['half', 'THIRDS', '', 7, null])('refuses %j as a split method it does not know', async (splitMethod) => {
    const { record } = await household();

    const reply = await record({ splitMethod });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_SPLIT_METHOD', message: 'ไม่รู้จักวิธีแบ่งนี้' });
  });
});

describe('คนเดียว', () => {
  it('records an expense that belongs to the other member alone', async () => {
    const { me, partner, record } = await household();

    const reply = await record({ amount: '89', splitMethod: 'SOLO', soloMemberId: partner.id });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      totalSatang: 8900,
      splitMethod: 'SOLO',
      shares: [{ member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 8900 }],
      createdBy: { id: me.id, displayName: MEMBER.displayName },
    });
  });

  it.each([{}, { splitMethod: 'SOLO' }])(
    'starts a new expense as belonging to the member who recorded it alone, given %j',
    async (fields) => {
      const { me, record } = await household();

      const reply = await record({ amount: '89', ...fields });

      expect(reply.status).toBe(201);
      expect(reply.body.entry.splitMethod).toBe('SOLO');
      expect(reply.body.entry.shares).toEqual([
        { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 8900 },
      ]);
    },
  );

  it.each(['00000000-0000-4000-8000-000000000000', 'not-a-uuid', 5, null])(
    'refuses %j as a member the expense could belong to',
    async (soloMemberId) => {
      const { api, record } = await household();

      const reply = await record({ soloMemberId });

      expect(reply.status).toBe(400);
      expect(reply.body).toEqual({ code: 'MEMBER_NOT_FOUND', message: 'ไม่พบสมาชิกคนนี้' });
      expect((await api.get('/entries')).body.entries).toEqual([]);
    },
  );
});

describe('กำหนดเอง', () => {
  it('takes the share of each member as given', async () => {
    const { me, partner, record } = await household();

    const reply = await record({
      amount: '300',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: partner.id, amount: '119.50' },
        { memberId: me.id, amount: '180.5' },
      ],
    });

    expect(reply.status).toBe(201);
    expect(reply.body.entry).toMatchObject({
      totalSatang: 30000,
      splitMethod: 'CUSTOM',
      shares: [
        { member: { id: me.id, displayName: MEMBER.displayName }, amountSatang: 18050 },
        { member: { id: partner.id, displayName: PARTNER.displayName }, amountSatang: 11950 },
      ],
    });
  });

  it.each([
    ['less', '100', '199.99'],
    ['more', '200', '100.01'],
  ])('refuses shares that add up to %s than the total amount', async (_case, mine, theirs) => {
    const { api, me, partner, record } = await household();

    const reply = await record({
      amount: '300',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount: mine },
        { memberId: partner.id, amount: theirs },
      ],
    });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'SHARES_NOT_EQUAL_TOTAL', message: 'ส่วนแบ่งรวมกันต้องเท่ากับยอดเต็ม' });
    expect((await api.get('/entries')).body.entries).toEqual([]);
  });

  it.each(['0', '-5', 'abc', '1.234', '', null, 150])('refuses %j as the share of a member', async (amount) => {
    const { me, partner, record } = await household();

    const reply = await record({
      amount: '300',
      splitMethod: 'CUSTOM',
      shares: [
        { memberId: me.id, amount },
        { memberId: partner.id, amount: '150' },
      ],
    });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({
      code: 'INVALID_SHARE_AMOUNT',
      message: 'ส่วนแบ่งของแต่ละคนต้องเป็นจำนวนเงินที่มากกว่าศูนย์',
    });
  });

  it.each<[string, (me: string, partner: string) => unknown]>([
    ['no shares', () => undefined],
    ['shares that are not a list', () => 'half each'],
    ['an empty list', () => []],
    ['a share for one member only', (me) => [{ memberId: me, amount: '300' }]],
    ['two shares for the same member', (me) => [{ memberId: me, amount: '150' }, { memberId: me, amount: '150' }]],
    [
      'a share for someone outside the household',
      (me) => [{ memberId: me, amount: '150' }, { memberId: '00000000-0000-4000-8000-000000000000', amount: '150' }],
    ],
    [
      'a third share',
      (me, partner) => [{ memberId: me, amount: '100' }, { memberId: partner, amount: '100' }, { memberId: me, amount: '100' }],
    ],
    ['a share that is not an object', (me) => [{ memberId: me, amount: '150' }, null]],
  ])('refuses %s', async (_case, sharesOf) => {
    const { me, partner, record } = await household();

    const reply = await record({ amount: '300', splitMethod: 'CUSTOM', shares: sharesOf(me.id, partner.id) });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'INVALID_SHARES', message: 'กรอกส่วนแบ่งของสมาชิกทั้งสองคน' });
  });

  it('refuses custom shares while the household has only one member', async () => {
    const api = await loggedInClient(t);
    const me = (await api.get('/auth/me')).body.member as { id: string };
    const food = await t.db.category.create({ data: { kind: 'EXPENSE', name: 'อาหารและเครื่องดื่ม', sortOrder: 0 } });

    const reply = await api.post('/entries', {
      amount: '300',
      categoryId: food.id,
      title: 'หมูกระทะ',
      splitMethod: 'CUSTOM',
      shares: [{ memberId: me.id, amount: '300' }],
    });

    expect(reply.status).toBe(400);
    expect(reply.body).toEqual({ code: 'SPLIT_NEEDS_TWO_MEMBERS', message: 'แบ่งรายจ่ายได้เมื่อบ้านมีสมาชิกสองคน' });
  });
});
