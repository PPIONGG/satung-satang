import { Body, Controller, Get, Inject, Param, Put, Query } from '@nestjs/common';
import { ApiError } from '../api-error';
import { Member } from '../auth/auth.guard';
import { FOOD_AND_DRINKS_KEY } from '../categories/default-categories';
import { CLOCK, type Clock } from '../clock';
import { type Cycle, isWithin } from '../cycle';
import { UUID } from '../entries/entry-fields';
import { householdMembersSeenBy } from '../members/household-members';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';
import { PrismaService } from '../prisma.service';
import { budgetsOfCycle, recordBudgetChange } from './budget-history';
import { type DailyFood, dailyFoodWithoutBudget, foodAllowanceOf, lastDayOf, yesterdayOf } from './food-allowance';
import { foodBreakdownOf, type FoodSpending, foodSpendingOf } from './food-breakdown';
import { fieldsOf } from '../request-body';
import { datesWithin, requestedCycle } from '../requested-cycle';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { storedDateOf, thaiDate } from '../thai-time';

function budgetStatus(budgetSatang: number | null, spending: FoodSpending, cycle: Cycle, today: string, lastDayOfPreviousCycle: DailyFood | null) {
  const spentTodaySatang = isWithin(cycle, today) ? spending.spentTodaySatang : null;
  if (budgetSatang === null) {
    const dailyFood = dailyFoodWithoutBudget(cycle, today, spending);
    return {
      budgetSatang,
      spentSatang: spending.spentSatang,
      remainingSatang: null,
      overBudget: false,
      dailyAllowanceSatang: null,
      spentTodaySatang,
      todayAgainstDailyAllowanceSatang: null,
      savedSatang: null,
      yesterday: yesterdayOf(dailyFood, today, lastDayOfPreviousCycle),
      dailyFood,
    };
  }
  const allowance = foodAllowanceOf({ budgetSatang, cycle, today, spending });
  return {
    budgetSatang,
    spentSatang: spending.spentSatang,
    remainingSatang: budgetSatang - spending.spentSatang,
    overBudget: spending.spentSatang > budgetSatang,
    dailyAllowanceSatang: allowance.dailyAllowanceSatang,
    spentTodaySatang,
    todayAgainstDailyAllowanceSatang: spentTodaySatang === null ? null : allowance.dailyAllowanceSatang - spentTodaySatang,
    savedSatang: allowance.savedSatang,
    yesterday: yesterdayOf(allowance.dailyFood, today, lastDayOfPreviousCycle),
    dailyFood: allowance.dailyFood,
  };
}

@Controller('food-budget')
export class FoodBudgetController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async status(@Member() viewer: CurrentMember, @Query('cycle') dateInCycle: unknown) {
    const now = this.clock.now();
    const today = thaiDate(now);
    const { cycle, previous } = requestedCycle(dateInCycle, now, await loadCycleStartDay(this.prisma));
    const personalFoodBudget = { scope: 'PERSONAL', category: { key: FOOD_AND_DRINKS_KEY } } as const;
    const foodEntryFields = { date: true, mealKind: true, shares: { select: { memberId: true, amountSatang: true } } } as const;
    const startsToday = today === cycle.start;
    const [members, budgets, foodEntries, previousBudgets, lastDayEntries] = await Promise.all([
      householdMembersSeenBy(this.prisma, viewer.id),
      budgetsOfCycle(this.prisma, cycle, personalFoodBudget),
      this.prisma.entry.findMany({ where: { category: { key: FOOD_AND_DRINKS_KEY }, date: datesWithin(cycle) }, select: foodEntryFields }),
      startsToday ? budgetsOfCycle(this.prisma, previous, personalFoodBudget) : [],
      startsToday
        ? this.prisma.entry.findMany({ where: { category: { key: FOOD_AND_DRINKS_KEY }, date: storedDateOf(previous.end) }, select: foodEntryFields })
        : [],
    ]);
    const lastDayOfPreviousCycle = (memberId: string): DailyFood | null => {
      const budgetSatang = previousBudgets.find((budget) => budget.memberId === memberId)?.amountSatang;
      if (budgetSatang === undefined) return null;
      return lastDayOf({ budgetSatang, cycle: previous, today, spending: foodSpendingOf(lastDayEntries, memberId, today) });
    };

    return {
      cycle,
      today: isWithin(cycle, today) ? today : null,
      members: members.map((member) => {
        const status = budgetStatus(
          budgets.find((budget) => budget.memberId === member.id)?.amountSatang ?? null,
          foodSpendingOf(foodEntries, member.id, today),
          cycle,
          today,
          lastDayOfPreviousCycle(member.id),
        );
        return { member, ...status, ...foodBreakdownOf(foodEntries, member.id) };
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

    await recordBudgetChange(this.prisma, {
      categoryId: food.id,
      dailyAllowanceEnabled: true,
      amounts: [{ memberId: member.id, amountSatang }],
      updatedById: editor.id,
      updatedAt: this.clock.now(),
    });
    return { budget: { memberId: member.id, budgetSatang: amountSatang } };
  }
}
