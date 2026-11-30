import { createHash } from 'node:crypto';
import { Inject, Injectable } from '@nestjs/common';
import { ApiError } from '../api-error';
import { CLOCK, type Clock } from '../clock';
import { PrismaService } from '../prisma.service';

const MAX_WRONG_ATTEMPTS = 5;
const MINUTE_MS = 60 * 1000;
const WINDOW_MS = 15 * MINUTE_MS;
const LOCK_MS = 15 * MINUTE_MS;

interface ReservedAttempt {
  attemptCount: number;
  lockedUntil: Date | null;
}

function hashUsername(username: string): string {
  return createHash('sha256').update(username).digest('hex');
}

function tooManyAttempts(retryAt: Date, now: Date): ApiError {
  const minutes = Math.ceil((retryAt.getTime() - now.getTime()) / MINUTE_MS);
  return new ApiError(429, 'TOO_MANY_ATTEMPTS', `ลองรหัสผ่านผิดหลายครั้งเกินไป ลองใหม่ได้ในอีก ${minutes} นาที`);
}

@Injectable()
export class LoginThrottleService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(CLOCK) private readonly clock: Clock,
  ) {}

  async attempt<T>(username: string, verify: () => Promise<T | null>): Promise<T | null> {
    const usernameHash = hashUsername(username);
    const now = this.clock.now();
    const windowCutoff = new Date(now.getTime() - WINDOW_MS);
    await this.forgetStale(now, windowCutoff);
    const reserved = await this.reserve(usernameHash, now, windowCutoff);
    if (reserved.lockedUntil && reserved.lockedUntil > now) throw tooManyAttempts(reserved.lockedUntil, now);
    if (reserved.attemptCount > MAX_WRONG_ATTEMPTS) throw tooManyAttempts(new Date(now.getTime() + LOCK_MS), now);

    const result = await verify();
    if (result === null) await this.recordWrong(usernameHash, reserved.attemptCount);
    else await this.prisma.loginThrottle.deleteMany({ where: { usernameHash } });
    return result;
  }

  private async forgetStale(now: Date, windowCutoff: Date): Promise<void> {
    await this.prisma.loginThrottle.deleteMany({
      where: {
        windowStartedAt: { lte: windowCutoff },
        OR: [{ lockedUntil: null }, { lockedUntil: { lte: now } }],
      },
    });
  }

  private async reserve(usernameHash: string, now: Date, windowCutoff: Date): Promise<ReservedAttempt> {
    const [reserved] = await this.prisma.$queryRaw<ReservedAttempt[]>`
      INSERT INTO "LoginThrottle" ("usernameHash", "attemptCount", "windowStartedAt")
      VALUES (${usernameHash}, 1, ${now}::timestamptz)
      ON CONFLICT ("usernameHash") DO UPDATE SET
        "attemptCount" = CASE
          WHEN "LoginThrottle"."lockedUntil" > ${now}::timestamptz THEN "LoginThrottle"."attemptCount"
          WHEN "LoginThrottle"."lockedUntil" IS NOT NULL OR "LoginThrottle"."windowStartedAt" <= ${windowCutoff}::timestamptz THEN 1
          ELSE "LoginThrottle"."attemptCount" + 1
        END,
        "windowStartedAt" = CASE
          WHEN "LoginThrottle"."lockedUntil" > ${now}::timestamptz THEN "LoginThrottle"."windowStartedAt"
          WHEN "LoginThrottle"."lockedUntil" IS NOT NULL OR "LoginThrottle"."windowStartedAt" <= ${windowCutoff}::timestamptz THEN ${now}::timestamptz
          ELSE "LoginThrottle"."windowStartedAt"
        END,
        "lockedUntil" = CASE
          WHEN "LoginThrottle"."lockedUntil" > ${now}::timestamptz THEN "LoginThrottle"."lockedUntil"
          ELSE NULL
        END
      RETURNING "attemptCount", "lockedUntil"`;
    return reserved;
  }

  private async recordWrong(usernameHash: string, attemptCount: number): Promise<void> {
    if (attemptCount < MAX_WRONG_ATTEMPTS) return;
    await this.prisma.loginThrottle.updateMany({
      where: { usernameHash },
      data: { lockedUntil: new Date(this.clock.now().getTime() + LOCK_MS) },
    });
  }
}
