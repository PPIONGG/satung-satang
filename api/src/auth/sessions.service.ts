import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock';
import { type CurrentMember, toCurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { SESSION_IDLE_MS } from './session-cookie';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async start(memberId: string): Promise<string> {
    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    await this.prisma.session.create({
      data: {
        tokenHash: hashToken(token),
        memberId,
        createdAt: now,
        expiresAt: new Date(now.getTime() + SESSION_IDLE_MS),
      },
    });
    return token;
  }

  async resolve(token: string): Promise<CurrentMember | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { member: true },
    });
    if (!session) return null;

    if (!(await this.renewIfLive(session.id))) {
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    return toCurrentMember(session.member);
  }

  private async renewIfLive(sessionId: string): Promise<boolean> {
    const now = this.clock.now();
    const renewed = await this.prisma.session.updateMany({
      where: { id: sessionId, expiresAt: { gt: now } },
      data: { expiresAt: new Date(now.getTime() + SESSION_IDLE_MS) },
    });
    return renewed.count === 1;
  }

  async changePasswordAndEndOtherSessions(memberId: string, keepToken: string, passwordHash: string): Promise<void> {
    await this.prisma.$transaction([
      this.prisma.member.update({ where: { id: memberId }, data: { passwordHash } }),
      this.prisma.session.deleteMany({ where: { memberId, tokenHash: { not: hashToken(keepToken) } } }),
    ]);
  }

  async end(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}
