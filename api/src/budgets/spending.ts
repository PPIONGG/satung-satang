import { calendarDateOf } from '../thai-time';

export interface Spending {
  spentSatang: number;
  spentOn: ReadonlyMap<string, number>;
}

export function spendingOf<Expense extends { date: Date }>(expenses: readonly Expense[], amountOf: (expense: Expense) => number): Spending {
  const spentOn = new Map<string, number>();
  let spentSatang = 0;
  for (const expense of expenses) {
    const date = calendarDateOf(expense.date);
    const amountSatang = amountOf(expense);
    spentOn.set(date, (spentOn.get(date) ?? 0) + amountSatang);
    spentSatang += amountSatang;
  }
  return { spentSatang, spentOn };
}
