import { Controller, Get, Inject } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { CLOCK, type Clock } from '../clock';
import { cycleOf } from '../cycle';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { loadCycleStartDay } from '../settings/cycle-start-day';
import { thaiDate } from '../thai-time';
import { fixedCostsSeenBy } from './fixed-costs';

@Controller('fixed-costs')
export class FixedCostsController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async plan(@Member() viewer: CurrentMember) {
    const currentCycle = cycleOf(thaiDate(this.clock.now()), await loadCycleStartDay(this.prisma));
    return fixedCostsSeenBy(this.prisma, viewer.id, currentCycle);
  }
}
