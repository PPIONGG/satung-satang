import { apiGet, type CategoryChoice, type HouseholdMember, type Member, type SystemStatus } from '@/lib/api';
import type { ApiResult } from '@/lib/api-result';
import type { CalendarDate } from '@/lib/format';

export interface EntryFormChoices {
  expenseCategories: CategoryChoice[];
  incomeCategories: CategoryChoice[];
  today: CalendarDate;
  members: HouseholdMember[];
  viewerId: string;
}

export async function loadEntryFormChoices(): Promise<ApiResult<EntryFormChoices>> {
  const [expenseCategories, incomeCategories, status, members, me] = await Promise.all([
    apiGet<{ categories: CategoryChoice[] }>('/categories?kind=EXPENSE'),
    apiGet<{ categories: CategoryChoice[] }>('/categories?kind=INCOME'),
    apiGet<SystemStatus>('/status'),
    apiGet<{ members: HouseholdMember[] }>('/members'),
    apiGet<{ member: Member }>('/auth/me'),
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
