import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import { cycleOf, DEFAULT_CYCLE_START_DAY, nextCycle, previousCycle } from '../cycle';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { storedDateOf, thaiDate } from '../thai-time';
import { parseCalendarDate } from './entry-fields';
import { entryViewInclude, toEntryView } from './entry-view';
import { deleteEntry, editEntry, findEntry, recordEntry } from './entry-store';

function fieldsOf(body: unknown): Record<string, unknown> {
  return body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
}

@Controller('entries')
export class EntriesController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async list(@Query('cycle') dateInCycle: unknown) {
    const startDay = DEFAULT_CYCLE_START_DAY;
    const cycle = cycleOf(
      dateInCycle === undefined ? thaiDate(this.clock.now()) : parseCalendarDate(dateInCycle),
      startDay,
    );
    const entries = await this.prisma.entry.findMany({
      where: { date: { gte: storedDateOf(cycle.start), lte: storedDateOf(cycle.end) } },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: entryViewInclude,
    });
    return {
      cycle: {
        ...cycle,
        previousStart: previousCycle(cycle, startDay).start,
        nextStart: nextCycle(cycle, startDay).start,
      },
      entries: entries.map(toEntryView),
    };
  }

  @Post()
  async record(@Member() member: CurrentMember, @Body() body: unknown) {
    return { entry: await recordEntry(this.prisma, member, fieldsOf(body), this.clock.now()) };
  }

  @Get(':id')
  async find(@Param('id') id: string) {
    return { entry: await findEntry(this.prisma, id) };
  }

  @Put(':id')
  async edit(@Member() member: CurrentMember, @Param('id') id: string, @Body() body: unknown) {
    return { entry: await editEntry(this.prisma, member, id, fieldsOf(body), this.clock.now()) };
  }

  @Delete(':id')
  @HttpCode(HttpStatus.NO_CONTENT)
  async delete(@Param('id') id: string) {
    await deleteEntry(this.prisma, id);
  }
}
