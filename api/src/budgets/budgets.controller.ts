import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Put, Query } from '@nestjs/common';
import type { Category } from '@prisma/client';
import { ApiError } from '../api-error';
import { Member } from '../auth/auth.guard';
import { inSetOrder } from '../categories/categories.controller';
import { isFoodAndDrinks } from '../categories/default-categories';
import { CLOCK, type Clock } from '../clock';
import { cycleOf, isWithin } from '../cycle';
import { UUID } from '../entries/entry-fields';
import { householdMembersSeenBy } from '../members/household-members';
import type { CurrentMember } from '../members/member';
import { parseBahtAmount } from '../money';
import { PrismaService } from '../prisma.service';
import { fieldsOf } from '../request-body';
import { datesWithin, requestedCycle } from '../requested-cycle';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { thaiDate } from '../thai-time';
import { budgetsOfCycle, recordPersonalBudgetChange } from './budget-history';

function personalBudgetStatus(budgetSatang: number, spentSatang: number) {
  const overBudget = spentSatang > budgetSatang;
  return {
    budgetSatang,
    spentSatang,
    remainingSatang: budgetSatang - spentSatang,
    overBudget,
    overBudgetSatang: overBudget ? spentSatang - budgetSatang : null,
  };
}

function parseMemberAmounts(raw: unknown, householdIds: readonly string[]): Map<string, number> {
  if (!Array.isArray(raw) || raw.length === 0) {
    throw new ApiError(400, 'BUDGET_MEMBERS_REQUIRED', 'ใส่งบของสมาชิกอย่างน้อยหนึ่งคน');
  }
  const amounts = new Map<string, number>();
  for (const item of raw) {
    const { memberId, amount } = fieldsOf(item);
    if (typeof memberId !== 'string' || !householdIds.includes(memberId)) {
      throw new ApiError(400, 'MEMBER_NOT_FOUND', 'ไม่พบสมาชิกคนนี้');
    }
    if (amounts.has(memberId)) throw new ApiError(400, 'DUPLICATE_BUDGET_MEMBER', 'ใส่งบของสมาชิกคนเดียวกันซ้ำ');
    amounts.set(memberId, parseBahtAmount(amount));
  }
  return amounts;
}

@Controller('budgets')
export class BudgetsController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async list(@Member() viewer: CurrentMember, @Query('cycle') dateInCycle: unknown) {
    const now = this.clock.now();
    const today = thaiDate(now);
    const { cycle } = requestedCycle(dateInCycle, now, await loadCycleStartDay(this.prisma));
    const [members, values] = await Promise.all([
      householdMembersSeenBy(this.prisma, viewer.id),
      budgetsOfCycle(this.prisma, cycle, { scope: 'PERSONAL' }),
    ]);
    const categoryIds = [...new Set(values.map((value) => value.categoryId))];
    const [categories, expenses] = await Promise.all([
      this.prisma.category.findMany({ where: { id: { in: categoryIds } }, orderBy: inSetOrder, select: { id: true, name: true, hidden: true, key: true } }),
      this.prisma.entry.findMany({
        where: { categoryId: { in: categoryIds }, date: datesWithin(cycle) },
        select: { categoryId: true, shares: { select: { memberId: true, amountSatang: true } } },
      }),
    ]);

    const spentBy = (categoryId: string, memberId: string) =>
      expenses
        .filter((expense) => expense.categoryId === categoryId)
        .flatMap((expense) => expense.shares)
        .filter((share) => share.memberId === memberId)
        .reduce((spentSatang, share) => spentSatang + share.amountSatang, 0);

    return {
      cycle,
      today: isWithin(cycle, today) ? today : null,
      changeable: cycle.end >= today,
      budgets: categories.map(({ key, ...category }) => {
        const ofCategory = values.filter((value) => value.categoryId === category.id);
        return {
          category: { ...category, system: isFoodAndDrinks({ key }) },
          scope: 'PERSONAL' as const,
          dailyAllowanceEnabled: ofCategory.some((value) => value.dailyAllowanceEnabled),
          members: members.flatMap((member) => {
            const value = ofCategory.find((candidate) => candidate.memberId === member.id);
            return value ? [{ member, ...personalBudgetStatus(value.amountSatang, spentBy(category.id, member.id)) }] : [];
          }),
        };
      }),
    };
  }

  @Put(':categoryId')
  async setBudget(@Member() editor: CurrentMember, @Param('categoryId') categoryId: string, @Body() body: unknown) {
    const category = await this.existingCategory(categoryId);
    if (category.kind !== 'EXPENSE') throw new ApiError(400, 'NOT_EXPENSE_CATEGORY', 'ตั้งงบได้เฉพาะหมวดรายจ่าย');
    if (category.hidden) throw new ApiError(400, 'CATEGORY_HIDDEN', 'หมวดนี้ซ่อนอยู่ ตั้งงบไม่ได้');
    const household = await this.prisma.member.findMany({ select: { id: true } });
    const amounts = parseMemberAmounts(
      fieldsOf(body).members,
      household.map((member) => member.id),
    );

    await recordPersonalBudgetChange(this.prisma, {
      categoryId: category.id,
      dailyAllowanceEnabled: isFoodAndDrinks(category),
      amounts: household.map((member) => ({ memberId: member.id, amountSatang: amounts.get(member.id) ?? null })),
      updatedById: editor.id,
      updatedAt: this.clock.now(),
    });
    return {
      budget: {
        categoryId: category.id,
        members: [...amounts].map(([memberId, budgetSatang]) => ({ memberId, budgetSatang })),
      },
    };
  }

  @Delete(':categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeBudget(@Member() editor: CurrentMember, @Param('categoryId') categoryId: string) {
    const category = await this.existingCategory(categoryId);
    const now = this.clock.now();
    const currentCycle = cycleOf(thaiDate(now), await loadCycleStartDay(this.prisma));
    const current = await budgetsOfCycle(this.prisma, currentCycle, { categoryId: category.id, scope: 'PERSONAL' });
    if (current.length === 0) throw new ApiError(404, 'BUDGET_NOT_FOUND', 'หมวดนี้ไม่มีงบในรอบบัญชีนี้');

    await recordPersonalBudgetChange(this.prisma, {
      categoryId: category.id,
      dailyAllowanceEnabled: isFoodAndDrinks(category),
      amounts: current.flatMap((value) => (value.memberId === null ? [] : [{ memberId: value.memberId, amountSatang: null }])),
      updatedById: editor.id,
      updatedAt: now,
    });
  }

  private async existingCategory(id: string): Promise<Category> {
    const category = UUID.test(id) ? await this.prisma.category.findUnique({ where: { id } }) : null;
    if (!category) throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'ไม่พบหมวดนี้');
    return category;
  }
}
