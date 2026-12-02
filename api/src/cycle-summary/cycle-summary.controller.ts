import { Controller, Get, Inject, Query } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { overBudgetCategoriesOfCycle } from '../budgets/category-budgets';
import { CLOCK, type Clock } from '../clock';
import { daysElapsed, isWithin } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { requestedCycle } from '../requested-cycle';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { thaiDate } from '../thai-time';
import {
  basisPointsOf,
  comparedWithPrevious,
  dailyExpenses,
  expenseByCategory,
  expenseByMember,
  largestExpenses,
  totalsByType,
} from './cycle-totals';

@Controller('cycle-summary')
export class CycleSummaryController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async summary(@Member() viewer: CurrentMember, @Query('cycle') dateInCycle: unknown) {
    const now = this.clock.now();
    const { cycle, previous } = requestedCycle(dateInCycle, now, await loadCycleStartDay(this.prisma));
    const [totals, previousTotals] = await Promise.all([
      totalsByType(this.prisma, cycle),
      totalsByType(this.prisma, previous),
    ]);

    const incomeSatang = totals.totalOf('INCOME');
    const expenseSatang = totals.totalOf('EXPENSE');
    const balanceSatang = incomeSatang - expenseSatang;
    const today = thaiDate(now);
    const daysCounted = daysElapsed(cycle, today);
    const averageDailyExpenseSatang =
      daysCounted === 0 ? null : divideRoundingHalfAwayFromZero(expenseSatang, daysCounted);
    const [byMember, byCategory, largest, byDay, overBudgetCategories] = await Promise.all([
      expenseByMember(this.prisma, viewer.id, cycle, expenseSatang),
      expenseByCategory(this.prisma, cycle, expenseSatang),
      largestExpenses(this.prisma, cycle),
      dailyExpenses(this.prisma, cycle, today, averageDailyExpenseSatang),
      overBudgetCategoriesOfCycle(this.prisma, viewer.id, cycle, today),
    ]);
    return {
      cycle,
      today: isWithin(cycle, today) ? today : null,
      incomeSatang,
      expenseSatang,
      balanceSatang,
      savingsRateBasisPoints: basisPointsOf(balanceSatang, incomeSatang),
      daysCounted,
      averageDailyExpenseSatang,
      entryCount: totals.entryCount,
      entryCountByType: {
        INCOME: totals.countOf('INCOME'),
        EXPENSE: totals.countOf('EXPENSE'),
        LOAN_OUT: totals.countOf('LOAN_OUT'),
        LOAN_REPAYMENT: totals.countOf('LOAN_REPAYMENT'),
      },
      loanOutSatang: totals.totalOf('LOAN_OUT'),
      loanRepaymentSatang: totals.totalOf('LOAN_REPAYMENT'),
      comparedWithPrevious: comparedWithPrevious(totals, previousTotals),
      expenseByMember: byMember,
      expenseByCategory: byCategory,
      largestExpenses: largest,
      dailyExpenses: byDay,
      overBudgetCategories,
    };
  }
}
