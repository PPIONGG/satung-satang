import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Put, Query } from '@nestjs/common';
import type { BudgetScope, Category } from '@prisma/client';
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
import { type BudgetHolderAmount, budgetsOfCycle, recordBudgetChange } from './budget-history';

function budgetStatus(budgetSatang: number, spentSatang: number) {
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

function parseScope(raw: unknown): BudgetScope {
  if (raw === undefined || raw === 'PERSONAL') return 'PERSONAL';
  if (raw === 'HOUSEHOLD') return 'HOUSEHOLD';
  throw new ApiError(400, 'INVALID_BUDGET_SCOPE', 'เลือกว่าเป็นงบรายคนหรืองบรวมของบ้าน');
}

type BudgetAmounts = { scope: 'PERSONAL'; memberAmounts: Map<string, number> } | { scope: 'HOUSEHOLD'; amountSatang: number };

function amountsOfEveryHolder(householdMemberIds: readonly string[], amounts: BudgetAmounts | null): BudgetHolderAmount[] {
  return [
    ...householdMemberIds.map((memberId) => ({
      memberId,
      amountSatang: amounts?.scope === 'PERSONAL' ? (amounts.memberAmounts.get(memberId) ?? null) : null,
    })),
    { memberId: null, amountSatang: amounts?.scope === 'HOUSEHOLD' ? amounts.amountSatang : null },
  ];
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
    const [members, values] = await Promise.all([householdMembersSeenBy(this.prisma, viewer.id), budgetsOfCycle(this.prisma, cycle)]);
    const categoryIds = [...new Set(values.map((value) => value.categoryId))];
    const [categories, expenses] = await Promise.all([
      this.prisma.category.findMany({ where: { id: { in: categoryIds } }, orderBy: inSetOrder, select: { id: true, name: true, hidden: true, key: true } }),
      this.prisma.entry.findMany({
        where: { categoryId: { in: categoryIds }, date: datesWithin(cycle) },
        select: { categoryId: true, totalSatang: true, shares: { select: { memberId: true, amountSatang: true } } },
      }),
    ]);

    const expensesOf = (categoryId: string) => expenses.filter((expense) => expense.categoryId === categoryId);
    const spentBy = (categoryId: string, memberId: string) =>
      expensesOf(categoryId)
        .flatMap((expense) => expense.shares)
        .filter((share) => share.memberId === memberId)
        .reduce((spentSatang, share) => spentSatang + share.amountSatang, 0);
    const spentByHousehold = (categoryId: string) =>
      expensesOf(categoryId).reduce((spentSatang, expense) => spentSatang + expense.totalSatang, 0);

    return {
      cycle,
      today: isWithin(cycle, today) ? today : null,
      changeable: cycle.end >= today,
      budgets: categories.map(({ key, ...category }) => {
        const ofCategory = values.filter((value) => value.categoryId === category.id);
        const common = {
          category: { ...category, system: isFoodAndDrinks({ key }) },
          dailyAllowanceEnabled: ofCategory.some((value) => value.dailyAllowanceEnabled),
        };
        const householdValue = ofCategory.find((value) => value.scope === 'HOUSEHOLD');
        if (householdValue) {
          return {
            ...common,
            scope: 'HOUSEHOLD' as const,
            household: budgetStatus(householdValue.amountSatang, spentByHousehold(category.id)),
          };
        }
        return {
          ...common,
          scope: 'PERSONAL' as const,
          members: members.flatMap((member) => {
            const value = ofCategory.find((candidate) => candidate.memberId === member.id);
            return value ? [{ member, ...budgetStatus(value.amountSatang, spentBy(category.id, member.id)) }] : [];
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
    const householdMemberIds = await this.householdMemberIds();
    const fields = fieldsOf(body);
    const scope = parseScope(fields.scope);
    if (scope === 'HOUSEHOLD' && isFoodAndDrinks(category)) {
      throw new ApiError(400, 'FOOD_BUDGET_PERSONAL_ONLY', 'งบค่ากินตั้งได้แค่งบรายคน');
    }
    const amounts: BudgetAmounts =
      scope === 'HOUSEHOLD'
        ? { scope, amountSatang: parseBahtAmount(fields.amount) }
        : { scope, memberAmounts: parseMemberAmounts(fields.members, householdMemberIds) };

    await recordBudgetChange(this.prisma, {
      categoryId: category.id,
      dailyAllowanceEnabled: isFoodAndDrinks(category),
      amounts: amountsOfEveryHolder(householdMemberIds, amounts),
      updatedById: editor.id,
      updatedAt: this.clock.now(),
    });
    return {
      budget:
        amounts.scope === 'HOUSEHOLD'
          ? { categoryId: category.id, scope: amounts.scope, budgetSatang: amounts.amountSatang }
          : {
              categoryId: category.id,
              scope: amounts.scope,
              members: [...amounts.memberAmounts].map(([memberId, budgetSatang]) => ({ memberId, budgetSatang })),
            },
    };
  }

  @Delete(':categoryId')
  @HttpCode(HttpStatus.NO_CONTENT)
  async removeBudget(@Member() editor: CurrentMember, @Param('categoryId') categoryId: string) {
    const category = await this.existingCategory(categoryId);
    const now = this.clock.now();
    const currentCycle = cycleOf(thaiDate(now), await loadCycleStartDay(this.prisma));
    const current = await budgetsOfCycle(this.prisma, currentCycle, { categoryId: category.id });
    if (current.length === 0) throw new ApiError(404, 'BUDGET_NOT_FOUND', 'หมวดนี้ไม่มีงบในรอบบัญชีนี้');
    await recordBudgetChange(this.prisma, {
      categoryId: category.id,
      dailyAllowanceEnabled: isFoodAndDrinks(category),
      amounts: amountsOfEveryHolder(await this.householdMemberIds(), null),
      updatedById: editor.id,
      updatedAt: now,
    });
  }

  private async householdMemberIds(): Promise<string[]> {
    const members = await this.prisma.member.findMany({ select: { id: true } });
    return members.map((member) => member.id);
  }

  private async existingCategory(id: string): Promise<Category> {
    const category = UUID.test(id) ? await this.prisma.category.findUnique({ where: { id } }) : null;
    if (!category) throw new ApiError(404, 'CATEGORY_NOT_FOUND', 'ไม่พบหมวดนี้');
    return category;
  }
}
