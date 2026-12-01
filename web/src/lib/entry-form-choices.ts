import type { CategoryChoice, HouseholdMember, Member, SystemStatus } from './api';
import type { ApiResult } from './api-result';
import type { CalendarDate } from './format';

export interface EntryFormChoices {
  expenseCategories: CategoryChoice[];
  incomeCategories: CategoryChoice[];
  today: CalendarDate;
  members: HouseholdMember[];
  viewerId: string;
}

export type ApiGetter = <T>(path: string) => Promise<ApiResult<T>>;

export async function loadEntryFormChoices(get: ApiGetter): Promise<ApiResult<EntryFormChoices>> {
  const [expenseCategories, incomeCategories, status, members, me] = await Promise.all([
    get<{ categories: CategoryChoice[] }>('/categories?kind=EXPENSE'),
    get<{ categories: CategoryChoice[] }>('/categories?kind=INCOME'),
    get<SystemStatus>('/status'),
    get<{ members: HouseholdMember[] }>('/members'),
    get<{ member: Member }>('/auth/me'),
  ]);
  if (!expenseCategories.ok) return expenseCategories;
  if (!incomeCategories.ok) return incomeCategories;
  if (!status.ok) return status;
  if (!members.ok) return members;
  if (!me.ok) return me;
  return {
    ok: true,
    data: {
      expenseCategories: expenseCategories.data.categories,
      incomeCategories: incomeCategories.data.categories,
      today: status.data.today,
      members: members.data.members,
      viewerId: me.data.member.id,
    },
  };
}
