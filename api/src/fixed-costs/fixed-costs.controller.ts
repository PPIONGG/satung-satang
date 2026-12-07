import { Controller, Get } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { fixedCostsSeenBy } from './fixed-costs';

@Controller('fixed-costs')
export class FixedCostsController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async plan(@Member() viewer: CurrentMember) {
    return fixedCostsSeenBy(this.prisma, viewer.id);
  }
}
