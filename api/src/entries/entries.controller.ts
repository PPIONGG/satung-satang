import { Body, Controller, Get, Inject, Post } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { entryViewInclude, toEntryView } from './entry-view';
import { recordSoloExpense } from './record-expense';

@Controller('entries')
export class EntriesController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async list() {
    const entries = await this.prisma.entry.findMany({
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: entryViewInclude,
    });
    return { entries: entries.map(toEntryView) };
  }

  @Post()
  async record(@Member() member: CurrentMember, @Body() body: unknown) {
    const fields = body !== null && typeof body === 'object' ? (body as Record<string, unknown>) : {};
    return { entry: await recordSoloExpense(this.prisma, member, fields, this.clock.now()) };
  }
}
