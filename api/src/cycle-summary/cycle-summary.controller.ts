import { Controller, Get, Inject, Query } from '@nestjs/common';
import type { EntryType } from '@prisma/client';
import { CLOCK, type Clock } from '../clock';
import { daysElapsed } from '../cycle';
import { divideRoundingHalfAwayFromZero } from '../money';
import { PrismaService } from '../prisma.service';
import { datesWithin, requestedCycle } from '../requested-cycle';
import { thaiDate } from '../thai-time';

const BASIS_POINTS_OF_WHOLE = 10_000;

@Controller('cycle-summary')
export class CycleSummaryController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async summary(@Query('cycle') dateInCycle: unknown) {
    const now = this.clock.now();
    const cycle = requestedCycle(dateInCycle, now);
    const totals = await this.prisma.entry.groupBy({
      by: ['type'],
      where: { date: datesWithin(cycle) },
      _sum: { totalSatang: true },
      _count: true,
    });
    const totalOf = (type: EntryType) => totals.find((total) => total.type === type)?._sum.totalSatang ?? 0;
    const countOf = (type: EntryType) => totals.find((total) => total.type === type)?._count ?? 0;

    const incomeSatang = totalOf('INCOME');
    const expenseSatang = totalOf('EXPENSE');
    const balanceSatang = incomeSatang - expenseSatang;
    const daysCounted = daysElapsed(cycle, thaiDate(now));
    return {
      cycle,
      incomeSatang,
      expenseSatang,
      balanceSatang,
      savingsRateBasisPoints:
        incomeSatang === 0 ? null : divideRoundingHalfAwayFromZero(balanceSatang * BASIS_POINTS_OF_WHOLE, incomeSatang),
      daysCounted,
      averageDailyExpenseSatang: daysCounted === 0 ? null : divideRoundingHalfAwayFromZero(expenseSatang, daysCounted),
      entryCount: countOf('INCOME') + countOf('EXPENSE'),
      loanOutSatang: totalOf('LOAN_OUT'),
      loanRepaymentSatang: totalOf('LOAN_REPAYMENT'),
    };
  }
}
