import { createHash, randomBytes } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { CLOCK, type Clock } from '../clock';
import { type CurrentMember, toCurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { SESSION_MS } from './session-cookie';

/** Only the hash of a token is stored, so the database alone cannot log anyone in. */
function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

@Injectable()
export class SessionsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  /** Start a session for the member and return the token for the cookie. */
  async start(memberId: string): Promise<string> {
    // 32 random bytes: far beyond guessing.
    const token = randomBytes(32).toString('base64url');
    const now = this.clock.now();
    await this.prisma.session.create({
      data: {
        tokenHash: hashToken(token),
        memberId,
        createdAt: now,
        expiresAt: new Date(now.getTime() + SESSION_MS),
      },
    });
    return token;
  }

  /**
   * The member a token belongs to, or null when the token is unknown or its
   * session has ended. Using a live session pushes its end 30 days ahead again.
   */
  async resolve(token: string): Promise<CurrentMember | null> {
    const session = await this.prisma.session.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { member: true },
    });
    if (!session) return null;

    // Check and renew in one write: a session that has expired, or that a logout
    // in another tab deleted a moment ago, matches nothing and is not revived.
    const now = this.clock.now();
    const renewed = await this.prisma.session.updateMany({
      where: { id: session.id, expiresAt: { gt: now } },
      data: { expiresAt: new Date(now.getTime() + SESSION_MS) },
    });
    if (renewed.count === 0) {
      // Left unused too long: the row is useless now, so it goes.
      await this.prisma.session.deleteMany({ where: { id: session.id } });
      return null;
    }
    return toCurrentMember(session.member);
  }

  /** End the session the token belongs to. The token stops working at once. */
  async end(token: string): Promise<void> {
    await this.prisma.session.deleteMany({ where: { tokenHash: hashToken(token) } });
  }
}
