import { Controller, Get, Inject } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock';
import { PrismaService } from '../prisma.service';
import { thaiDate } from '../thai-time';

@Controller('status')
export class StatusController {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async status() {
    const now = this.clock.now();
    const [{ version }] = await this.prisma.$queryRaw<{ version: string }[]>`SELECT version()`;
    return { database: { status: 'ok', version }, now: now.toISOString(), today: thaiDate(now) };
  }
}
