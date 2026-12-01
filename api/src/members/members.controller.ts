import { Controller, Get } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

@Controller('members')
export class MembersController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async list() {
    const members = await this.prisma.member.findMany({
      orderBy: { username: 'asc' },
      select: { id: true, displayName: true },
    });
    return { members };
  }
}
