import { Body, Controller, Get, Inject, Param, Put, Query } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { ApiError } from '../api-error';
import { Member } from '../auth/auth.guard';
import { FOOD_AND_DRINKS_KEY } from '../categories/default-categories';
import { CLOCK, type Clock } from '../clock';
import { type Cycle, daysElapsed, isWithin } from '../cycle';
import { UUID } from '../entries/entry-fields';
import type { CurrentMember } from '../members/member';
import { divideRoundingHalfAwayFromZero, parseBahtAmount } from '../money';
import { PrismaService } from '../prisma.service';
import { foodAllowanceOf } from './food-allowance';
import { dailyFoodOf, expectedSpentBy, foodBreakdownOf, type FoodSpending, foodSpendingOf, foodSpentOnDates } from './food-breakdown';
import { fieldsOf } from '../request-body';
import { datesWithin, requestedCycle } from '../requested-cycle';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { storedDateOf, thaiDate } from '../thai-time';

function budgetStatus(budgetSatang: number | null, spending: FoodSpending, spentOn: ReadonlyMap<string, number>, cycle: Cycle, today: string) {
  const todayIsInCycle = isWithin(cycle, today);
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
      savedSatang: null,
      spendableSatang: null,
      expectedSpentSatang: null,
      againstExpectedSatang: null,
    };
  }
  const dailyAllowanceSatang = divideRoundingHalfAwayFromZero(budgetSatang, cycle.days);
  const expectedSpentSatang = expectedSpentBy(budgetSatang, daysElapsed(cycle, today), cycle.days);
  const allowance = foodAllowanceOf({ budgetSatang, cycle, today, spentOn, spentSatang: spending.spentSatang });
  const todaysAllowanceSatang = todayIsInCycle ? allowance.remainingDailyAllowanceSatang : null;
  return {
    budgetSatang,
    spentSatang: spending.spentSatang,
    remainingSatang: budgetSatang - spending.spentSatang,
    overBudget: spending.spentSatang > budgetSatang,
    dailyAllowanceSatang,
    spentTodaySatang,
    todayAgainstDailyAllowanceSatang: todaysAllowanceSatang === null ? null : todaysAllowanceSatang - spending.spentTodaySatang,
    remainingDailyAllowanceSatang: todaysAllowanceSatang,
    savedSatang: allowance.savedSatang,
    spendableSatang: allowance.spendableSatang,
    expectedSpentSatang,
    againstExpectedSatang: expectedSpentSatang - spending.spentSatang,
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
    const [members, budgets, foodEntries] = await Promise.all([
      this.prisma.member.findMany({ orderBy: { username: 'asc' }, select: { id: true, displayName: true } }),
      this.prisma.budget.findMany({
        where: { scope: 'PERSONAL', category: { key: FOOD_AND_DRINKS_KEY }, effectiveFrom: { lte: storedDateOf(cycle.end) } },
        orderBy: { effectiveFrom: 'desc' },
        select: { memberId: true, amountSatang: true },
      }),
      this.prisma.entry.findMany({
        where: { category: { key: FOOD_AND_DRINKS_KEY }, date: datesWithin(cycle) },
        select: { date: true, mealKind: true, shares: { select: { memberId: true, amountSatang: true } } },
      }),
    ]);

    return {
      cycle,
      today: isWithin(cycle, today) ? today : null,
      members: members.map((member) => {
        const status = budgetStatus(
          budgets.find((budget) => budget.memberId === member.id)?.amountSatang ?? null,
          foodSpendingOf(foodEntries, member.id, storedDateOf(today)),
          foodSpentOnDates(foodEntries, member.id),
          cycle,
          today,
        );
        return {
          member,
          ...status,
          ...foodBreakdownOf(foodEntries, member.id),
          dailyFood: dailyFoodOf(foodEntries, { memberId: member.id, budgetSatang: status.budgetSatang, cycle, today }),
        };
      }),
    };
  }

  @Put(':memberId')
  async setBudget(@Member() editor: CurrentMember, @Param('memberId') memberId: string, @Body() body: unknown) {
    const amountSatang = parseBahtAmount(fieldsOf(body).amount);
    const member = UUID.test(memberId) ? await this.prisma.member.findUnique({ where: { id: memberId } }) : null;
    if (!member) throw new ApiError(404, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกคนนี้');
    const food = await this.prisma.category.findUnique({ where: { key: FOOD_AND_DRINKS_KEY } });
    if (!food) throw new ApiError(409, 'FOOD_CATEGORY_MISSING', 'ยังไม่มีหมวดอาหารและเครื่องดื่ม ให้สร้างหมวดตั้งต้นก่อน');

    const now = this.clock.now();
    const changedToday = { categoryId: food.id, memberId: member.id, effectiveFrom: storedDateOf(thaiDate(now)) };
    const changedValue = { amountSatang, updatedById: editor.id, updatedAt: now };
    const todaysChange = { categoryId_memberId_effectiveFrom: changedToday };
    const budget = await this.prisma.budget
      .upsert({
        where: todaysChange,
        create: { ...changedToday, scope: 'PERSONAL', dailyAllowanceEnabled: true, ...changedValue },
        update: changedValue,
      })
      .catch((error: unknown) => {
        if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002') throw error;
        return this.prisma.budget.update({ where: todaysChange, data: changedValue });
      });
    return { budget: { memberId: member.id, budgetSatang: budget.amountSatang } };
  }
}
