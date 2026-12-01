import { Body, Controller, Get, Inject, Post, Query } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import { cycleOf, DEFAULT_CYCLE_START_DAY, nextCycle, previousCycle } from '../cycle';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { storedDateOf, thaiDate } from '../thai-time';
import { parseCalendarDate } from './entry-fields';
import { entryViewInclude, toEntryView } from './entry-view';
import { recordEntry } from './record-entry';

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
    const fields = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    return { entry: await recordEntry(this.prisma, member, fields, this.clock.now()) };
  }
}
