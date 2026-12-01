import { Body, Controller, Get, Inject, Param, Put, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiError } from '../api-error';
import { Member } from '../auth/auth.guard';
import { FOOD_AND_DRINKS_KEY } from '../categories/default-categories';
import { CLOCK, type Clock } from '../clock';
import { type Cycle, daysElapsed } from '../cycle';
import { UUID } from '../entries/entry-fields';
import type { CurrentMember } from '../members/member';
import { divideRoundingHalfAwayFromZero, parseBahtAmount } from '../money';
import { PrismaService } from '../prisma.service';
import { foodBreakdownOf } from './food-breakdown';
import { fieldsOf } from '../request-body';
import { datesWithin, requestedCycle } from '../requested-cycle';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { storedDateOf, thaiDate } from '../thai-time';

interface FoodSpending {
  spentSatang: number;
  spentTodaySatang: number;
}

function budgetStatus(budgetSatang: number | null, spending: FoodSpending, cycle: Cycle, today: string) {
  const todayIsInCycle = today >= cycle.start && today <= cycle.end;
  const spentTodaySatang = todayIsInCycle ? spending.spentTodaySatang : null;
  if (budgetSatang === null) {
    return {
      budgetSatang,
      spentSatang: spending.spentSatang,
      remainingSatang: null,
      overBudget: false,
      dailyAllowanceSatang: null,
      spentTodaySatang,
      todayAgainstDailyAllowanceSatang: null,
      remainingDailyAllowanceSatang: null,
    };
  }
  const dailyAllowanceSatang = divideRoundingHalfAwayFromZero(budgetSatang, cycle.days);
  const daysLeftWithToday = cycle.days - daysElapsed(cycle, today) + 1;
  const leftBeforeTodaySatang = budgetSatang - (spending.spentSatang - spending.spentTodaySatang);
  return {
    budgetSatang,
    spentSatang: spending.spentSatang,
    remainingSatang: budgetSatang - spending.spentSatang,
    overBudget: spending.spentSatang > budgetSatang,
    dailyAllowanceSatang,
    spentTodaySatang,
    todayAgainstDailyAllowanceSatang: todayIsInCycle ? dailyAllowanceSatang - spending.spentTodaySatang : null,
    remainingDailyAllowanceSatang: todayIsInCycle
      ? divideRoundingHalfAwayFromZero(Math.max(leftBeforeTodaySatang, 0), daysLeftWithToday)
      : null,
  };
}

@Controller('food-budget')
export class FoodBudgetController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async status(@Query('cycle') dateInCycle: unknown) {
    const now = this.clock.now();
    const today = thaiDate(now);
    const { cycle } = requestedCycle(dateInCycle, now, await loadCycleStartDay(this.prisma));
    const foodSpending = { category: { key: FOOD_AND_DRINKS_KEY } };
    const [members, budgets, spent, spentToday, foodEntries] = await Promise.all([
      this.prisma.member.findMany({ orderBy: { username: 'asc' }, select: { id: true, displayName: true } }),
      this.prisma.budget.findMany({ where: { scope: 'PERSONAL', category: { key: FOOD_AND_DRINKS_KEY } } }),
      this.prisma.entryShare.groupBy({
        by: ['memberId'],
        where: { entry: { ...foodSpending, date: datesWithin(cycle) } },
        _sum: { amountSatang: true },
      }),
      this.prisma.entryShare.groupBy({
        by: ['memberId'],
        where: { entry: { ...foodSpending, date: storedDateOf(today) } },
        _sum: { amountSatang: true },
      }),
      this.prisma.entry.findMany({
        where: { ...foodSpending, date: datesWithin(cycle) },
        select: { mealKind: true, shares: { select: { memberId: true, amountSatang: true } } },
      }),
    ]);
    const sumOf = (rows: typeof spent, memberId: string) =>
      rows.find((row) => row.memberId === memberId)?._sum.amountSatang ?? 0;

    return {
      cycle,
      members: members.map((member) => ({
        member,
        ...budgetStatus(
          budgets.find((budget) => budget.memberId === member.id)?.amountSatang ?? null,
          { spentSatang: sumOf(spent, member.id), spentTodaySatang: sumOf(spentToday, member.id) },
          cycle,
          today,
        ),
        ...foodBreakdownOf(foodEntries, member.id),
      })),
    };
  }

  @Put(':memberId')
  async setBudget(@Member() editor: CurrentMember, @Param('memberId') memberId: string, @Body() body: unknown) {
    const amountSatang = parseBahtAmount(fieldsOf(body).amount);
    const member = UUID.test(memberId) ? await this.prisma.member.findUnique({ where: { id: memberId } }) : null;
    if (!member) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกคนนี้');
    const food = await this.prisma.category.findUnique({ where: { key: FOOD_AND_DRINKS_KEY } });
    if (!food) throw new ApiError(409, 'FOOD_CATEGORY_MISSING', 'ยังไม่มีหมวดอาหารและเครื่องดื่ม ให้สร้างหมวดตั้งต้นก่อน');

    const updated = { amountSatang, updatedById: editor.id, updatedAt: this.clock.now() };
    const personalFoodBudget = { categoryId_memberId: { categoryId: food.id, memberId: member.id } };
    const budget = await this.prisma.budget
      .upsert({
        where: personalFoodBudget,
        create: { categoryId: food.id, scope: 'PERSONAL', memberId: member.id, dailyAllowanceEnabled: true, ...updated },
        update: updated,
      })
      .catch((error: unknown) => {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        return this.prisma.budget.update({ where: personalFoodBudget, data: updated });
      });
    return { budget: { memberId: member.id, budgetSatang: budget.amountSatang } };
  }
}
