import { Body, Controller, Delete, HttpCode, HttpStatus, Inject, Param, Patch, Post, Put } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { fieldsOf } from '../request-body';
import { addRecurringExpense, deleteRecurringEntry, editRecurringExpense, setRecurringEntryStopped } from './recurring-entry-store';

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

  @Put(':id')
  async edit(@Member() member: CurrentMember, @Param('id') id: string, @Body() body: unknown) {
    return { recurringEntry: await editRecurringExpense(this.prisma, member, id, fieldsOf(body), this.clock.now()) };
  }

  @Patch(':id')
  async setStopped(@Member() member: CurrentMember, @Param('id') id: string, @Body() body: unknown) {
    return { recurringEntry: await setRecurringEntryStopped(this.prisma, member, id, fieldsOf(body), this.clock.now()) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string) {
    await deleteRecurringEntry(this.prisma, id);
  }
}
