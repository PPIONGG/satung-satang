import { Body, Controller, Delete, Get, HttpCode, HttpStatus, Inject, Param, Post, Put, Query } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { datesWithin, requestedCycle } from '../requested-cycle';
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
    const { cycle } = requestedCycle(dateInCycle, this.clock.now());
    const entries = await this.prisma.entry.findMany({
      where: { date: datesWithin(cycle) },
      orderBy: [{ date: 'desc' }, { createdAt: 'desc' }],
      include: entryViewInclude,
    });
    return { cycle, entries: entries.map(toEntryView) };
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
