import { Controller, Get } from '@nestjs/common';
import { Member } from '../auth/auth.guard';
import { PrismaService } from '../prisma.service';
import { householdMembersSeenBy } from './household-members';
import type { CurrentMember } from './member';

@Controller('members')
export class MembersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list(@Member() viewer: CurrentMember) {
    return { members: await householdMembersSeenBy(this.prisma, viewer.id) };
  }
}
