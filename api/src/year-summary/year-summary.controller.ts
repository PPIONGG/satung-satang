import { Controller, Get, Inject, Query } from '@nestjs/common';
import { ApiError } from '../api-error';
import { CLOCK, type Clock } from '../clock';
import { type Cycle, cycleOf, cyclesNamedInYear } from '../cycle';
import { basisPointsOf } from '../cycle-summary/cycle-totals';
import { PrismaService } from '../prisma.service';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { storedDateOf, thaiDate } from '../thai-time';

const YEAR = /^\d{4}$/;
const EARLIEST_YEAR = 2000;
const LATEST_YEAR = 2100;

interface DailyTotal {
  date: Date;
  type: 'INCOME' | 'EXPENSE';
  categoryId: string | null;
  satang: number;
}

interface CategoryName {
  id: string;
  name: string;
}

function parseYear(raw: unknown): number {
  const year = typeof raw === 'string' && YEAR.test(raw) ? Number(raw) : Number.NaN;
  if (!(year >= EARLIEST_YEAR && year <= LATEST_YEAR)) throw new ApiError(400, 'INVALID_YEAR', 'ปีไม่ถูกต้อง');
  return year;
}

function totalsOf(rows: DailyTotal[], categories: CategoryName[]) {
  const sumOf = (matching: DailyTotal[]) => matching.reduce((sum, row) => sum + row.satang, 0);
  const expenses = rows.filter((row) => row.type === 'EXPENSE');
  const incomeSatang = sumOf(rows.filter((row) => row.type === 'INCOME'));
  const expenseSatang = sumOf(expenses);
  const balanceSatang = incomeSatang - expenseSatang;
  return {
    incomeSatang,
    expenseSatang,
    balanceSatang,
    savingsRateBasisPoints: basisPointsOf(balanceSatang, incomeSatang),
    expenseByCategory: categories
      .map((category) => ({
        category,
        expenseSatang: sumOf(expenses.filter((row) => row.categoryId === category.id)),
      }))
      .filter((line) => line.expenseSatang > 0)
      .sort((a, b) => b.expenseSatang - a.expenseSatang || a.category.name.localeCompare(b.category.name, 'th')),
  };
}

function within(cycle: Cycle, rows: DailyTotal[]): DailyTotal[] {
  const start = storedDateOf(cycle.start).getTime();
  const end = storedDateOf(cycle.end).getTime();
  return rows.filter((row) => row.date.getTime() >= start && row.date.getTime() <= end);
}

@Controller('year-summary')
export class YearSummaryController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async summary(@Query('year') askedYear: unknown) {
    const cycleStartDay = await loadCycleStartDay(this.prisma);
    const year =
      askedYear === undefined
        ? Number(cycleOf(thaiDate(this.clock.now()), cycleStartDay).namedAfter.slice(0, 4))
        : parseYear(askedYear);
    const cycles = cyclesNamedInYear(year, cycleStartDay);
    const grouped = await this.prisma.entry.groupBy({
      by: ['date', 'type', 'categoryId'],
      where: {
        type: { in: ['INCOME', 'EXPENSE'] },
        date: { gte: storedDateOf(cycles[0].start), lte: storedDateOf(cycles[cycles.length - 1].end) },
      },
      _sum: { totalSatang: true },
    });
    const rows: DailyTotal[] = grouped.map((row) => ({
      date: row.date,
      type: row.type === 'INCOME' ? 'INCOME' : 'EXPENSE',
      categoryId: row.categoryId,
      satang: row._sum.totalSatang ?? 0,
    }));
    const categories = await this.prisma.category.findMany({
      where: { id: { in: rows.flatMap((row) => (row.categoryId ? [row.categoryId] : [])) } },
      select: { id: true, name: true },
    });

    return {
      year,
      cycles: cycles.map((cycle) => ({ cycle, ...totalsOf(within(cycle, rows), categories) })),
      total: totalsOf(rows, categories),
    };
  }
}
