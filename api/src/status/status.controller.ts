import { Controller, Get, HttpStatus, Inject, Logger, Res } from '@nestjs/common';
import type { Response } from 'express';
import { CLOCK, type Clock } from '../clock';
import { PrismaService } from '../prisma.service';
import { thaiDate } from '../thai-time';

/** GET /status: whether the API can reach its database, and what time the API thinks it is. */
@Controller('status')
export class StatusController {
  private readonly logger = new Logger(StatusController.name);

  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  @Get()
  async status(@Res({ passthrough: true }) res: Response) {
    const now = this.clock.now();
    const time = { now: now.toISOString(), today: thaiDate(now) };
    try {
      const [{ version }] = await this.prisma.$queryRaw<{ version: string }[]>`SELECT version()`;
      return { database: { status: 'ok', version }, ...time };
    } catch (error) {
      // The API itself is up, so it still answers; 503 tells callers it cannot serve data yet.
      this.logger.warn(`Database unreachable: ${error instanceof Error ? error.message : error}`);
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
      return { database: { status: 'down' }, ...time };
    }
  }
}
