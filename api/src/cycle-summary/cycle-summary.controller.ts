import { Controller, Get, Inject, Query } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock';
import { daysElapsed, isWithin } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import { PrismaService } from '../prisma.service';
import { requestedCycle } from '../requested-cycle';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { thaiDate } from '../thai-time';
import {
  basisPointsOf,
  comparedWithPrevious,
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
  async summary(@Query('cycle') dateInCycle: unknown) {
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
    const [byMember, byCategory, largest] = await Promise.all([
      expenseByMember(this.prisma, cycle, expenseSatang),
      expenseByCategory(this.prisma, cycle, expenseSatang),
      largestExpenses(this.prisma, cycle),
    ]);
    return {
      cycle,
      today: isWithin(cycle, today) ? today : null,
      incomeSatang,
      expenseSatang,
      balanceSatang,
      savingsRateBasisPoints: basisPointsOf(balanceSatang, incomeSatang),
      daysCounted,
      averageDailyExpenseSatang:
        daysCounted === 0 ? null : divideRoundingHalfAwayFromZero(expenseSatang, daysCounted),
      entryCount: totals.entryCount,
      loanOutSatang: totals.totalOf('LOAN_OUT'),
      loanRepaymentSatang: totals.totalOf('LOAN_REPAYMENT'),
      comparedWithPrevious: comparedWithPrevious(totals, previousTotals),
      expenseByMember: byMember,
      expenseByCategory: byCategory,
      largestExpenses: largest,
    };
  }
}
