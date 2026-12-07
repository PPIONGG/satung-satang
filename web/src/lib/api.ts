import { cookies } from 'next/headers';
import { type ApiResult, toResult } from './api-result';
import { apiUrl } from './api-url';
import type { CalendarDate } from './format';

export async function apiGet<T>(path: string): Promise<ApiResult<T>> {
  const visitorCookies = (await cookies()).toString();
  try {
    const res = await fetch(apiUrl() + path, {
      headers: visitorCookies ? { cookie: visitorCookies } : {},
      cache: 'no-store',
    });
    return await toResult<T>(res);
  } catch {
    return { ok: false, status: 0, code: null, message: 'เชื่อมต่อระบบไม่ได้ ลองใหม่อีกครั้ง' };
  }
}

export interface Member {
  id: string;
  username: string;
  displayName: string;
}

export type HouseholdMember = Pick<Member, 'id' | 'displayName'>;

export type MemberSlot = 1 | 2;

export interface MemberWithSlot extends HouseholdMember {
  slot: MemberSlot | null;
}

export type SplitMethod = 'SOLO' | 'HALF' | 'CUSTOM';

export type MealKind = 'MAIN_MEAL' | 'SNACK_AND_DRINK';

export interface Category {
  id: string;
  name: string;
}

export interface ManagedCategory extends Category {
  hidden: boolean;
  system: boolean;
  hasEntries: boolean;
}

export interface CategoryChoice extends Category {
  requiresMealKind: boolean;
}

export type EntryType = 'INCOME' | 'EXPENSE' | 'LOAN_OUT' | 'LOAN_REPAYMENT';

export interface Entry {
  id: string;
  type: EntryType;
  date: string;
  title: string;
  note: string | null;
  totalSatang: number;
  category: Category | null;
  splitMethod: SplitMethod | null;
  mealKind: MealKind | null;
  shares: { member: HouseholdMember; amountSatang: number }[];
  owner: HouseholdMember | null;
  createdBy: HouseholdMember;
  createdAt: string;
  updatedBy: HouseholdMember;
  updatedAt: string;
}

export interface Cycle {
  start: CalendarDate;
  end: CalendarDate;
  days: number;
  namedAfter: string;
  previousStart: CalendarDate;
  nextStart: CalendarDate;
}

export interface CycleSummary {
  cycle: Cycle;
  today: CalendarDate | null;
  incomeSatang: number;
  expenseSatang: number;
  balanceSatang: number;
  savingsRateBasisPoints: number | null;
  daysCounted: number;
  averageDailyExpenseSatang: number | null;
  entryCount: number;
  entryCountByType: Record<EntryType, number>;
  loanOutSatang: number;
  loanRepaymentSatang: number;
  comparedWithPrevious: { income: ChangeSincePrevious; expense: ChangeSincePrevious } | null;
  expenseByMember: { member: MemberWithSlot; expenseSatang: number; partOfExpensesBasisPoints: number | null }[];
  expenseByCategory: { category: Category; expenseSatang: number; partOfExpensesBasisPoints: number | null }[];
  largestExpenses: { id: string; title: string; date: CalendarDate; totalSatang: number; category: Category | null }[];
  dailyExpenses: { date: CalendarDate; expenseSatang: number | null; overAverageSatang: number | null }[];
  overBudgetCategories: { category: Pick<Category, 'id' | 'name'>; overBudgetSatang: number }[];
}

export interface ChangeSincePrevious {
  previousSatang: number;
  changeSatang: number;
  changeBasisPoints: number | null;
}

export interface DailyFood {
  date: CalendarDate;
  spentSatang: number | null;
  againstDailyAllowanceSatang: number | null;
}

export interface DailyFoodThatEnded {
  date: CalendarDate;
  spentSatang: number;
  againstDailyAllowanceSatang: number;
}

export interface MemberFoodBudget {
  member: MemberWithSlot;
  budgetSatang: number | null;
  spentSatang: number;
  remainingSatang: number | null;
  overBudget: boolean;
  dailyAllowanceSatang: number | null;
  spentTodaySatang: number | null;
  todayAgainstDailyAllowanceSatang: number | null;
  savedSatang: number | null;
  yesterday: DailyFoodThatEnded | null;
  dailyFood: DailyFood[];
  byMealKind: { mainMealSatang: number; snackAndDrinkSatang: number; unspecifiedSatang: number };
  bySharing: { sharedMealSatang: number; soloMealSatang: number };
}

export interface FoodBudget {
  cycle: Cycle;
  today: CalendarDate | null;
  members: MemberFoodBudget[];
}

export interface BudgetStatus {
  budgetSatang: number;
  spentSatang: number;
  remainingSatang: number;
  overBudget: boolean;
  overBudgetSatang: number | null;
  dailyAllowanceSatang: number | null;
  remainingDailyAllowanceSatang: number | null;
  expectedSpentSatang: number | null;
  againstExpectedSatang: number | null;
}

export interface MemberBudget extends BudgetStatus {
  member: MemberWithSlot;
}

export type BudgetScope = 'PERSONAL' | 'HOUSEHOLD';

export type CategoryBudget = {
  category: Category & { hidden: boolean; system: boolean };
  dailyAllowanceEnabled: boolean;
} & ({ scope: 'PERSONAL'; members: MemberBudget[] } | { scope: 'HOUSEHOLD'; household: BudgetStatus });

export interface Budgets {
  cycle: Cycle;
  today: CalendarDate | null;
  changeable: boolean;
  budgets: CategoryBudget[];
}

export type RecurringFrequency = 'EVERY_CYCLE' | 'YEARLY';

export type RecurringEntryType = 'EXPENSE' | 'INCOME';

export interface RecurringEntry {
  id: string;
  title: string;
  totalSatang: number;
  category: Category;
  splitMethod: SplitMethod;
  frequency: RecurringFrequency;
  dueDay: number | null;
  dueMonth: number | null;
  perCycleSatang: number;
  stopped: boolean;
  createdBy: HouseholdMember;
  shares: { member: MemberWithSlot; amountSatang: number; perCycleSatang: number }[];
}

export interface RecurringIncome {
  id: string;
  title: string;
  totalSatang: number;
  category: Category;
  frequency: RecurringFrequency;
  dueDay: number | null;
  dueMonth: number | null;
  perCycleSatang: number;
  stopped: boolean;
  createdBy: HouseholdMember;
  owner: MemberWithSlot;
}

export interface FixedCostsBudget {
  category: Category;
  scope: BudgetScope;
  budgetSatang: number;
  recurringEntriesOverBudgetSatang: number | null;
  members: { member: MemberWithSlot; budgetSatang: number; recurringEntriesOverBudgetSatang: number | null }[];
  recurringEntries: RecurringEntry[];
}

export interface FixedCostsOfMember {
  member: MemberWithSlot;
  fixedCostsSatang: number;
  recurringIncomeSatang: number;
  plannedLeftoverSatang: number | null;
}

export interface FixedCosts {
  household: { fixedCostsSatang: number };
  members: FixedCostsOfMember[];
  recurringIncomes: RecurringIncome[];
  budgets: FixedCostsBudget[];
  recurringEntries: RecurringEntry[];
}

export interface YearTotals {
  incomeSatang: number;
  expenseSatang: number;
  balanceSatang: number;
  savingsRateBasisPoints: number | null;
  expenseByCategory: { category: Category; expenseSatang: number }[];
}

export interface YearSummary {
  year: number;
  cycles: (YearTotals & { cycle: Pick<Cycle, 'start' | 'end' | 'days' | 'namedAfter'> })[];
  total: YearTotals;
}

export interface SystemStatus {
  database: { status: 'ok'; version: string };
  now: string;
  today: string;
}
