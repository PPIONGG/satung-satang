import { Body, Controller, Inject, Post } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { fieldsOf } from '../request-body';
import { addRecurringExpense } from './recurring-entry-store';

@Controller('recurring-entries')
export class RecurringEntriesController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Post()
  async add(@Member() member: CurrentMember, @Body() body: unknown) {
    return { recurringEntry: await addRecurringExpense(this.prisma, member, fieldsOf(body), this.clock.now()) };
  }
}
