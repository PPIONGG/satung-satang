import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from '../api-error';
import { AppConfig } from '../config';
import { authenticate } from '../members/authenticate';
import type { CurrentMember } from '../members/member';
import { requireAcceptableNewPassword } from '../members/new-password';
import { hashPassword } from '../members/password';
import { PrismaService } from '../prisma.service';
import { type AuthenticatedRequest, Member, Public } from './auth.guard';
import { LoginThrottleService } from './login-throttle.service';
import { clearSessionCookie, setSessionCookie } from './session-cookie';
import { SessionsService } from './sessions.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
    private readonly loginThrottle: LoginThrottleService,
    private readonly config: AppConfig,
  ) {}

  @Get('me')
  me(@Member() member: CurrentMember) {
    return { member };
  }

  @Public()
  @Post('login')
  @HttpCode(HttpStatus.OK)
  async login(@Body() body: unknown, @Res({ passthrough: true }) res: Response) {
    const { username, password } = (body ?? {}) as Record<string, unknown>;
    if (typeof username !== 'string' || !username.trim() || typeof password !== 'string' || !password) {
      throw new ApiError(400, 'MISSING_CREDENTIALS', 'กรอกชื่อผู้ใช้และรหัสผ่าน');
    }

    const typedUsername = username.trim();
    const member = await this.loginThrottle.attempt(typedUsername, () =>
      authenticate(this.prisma, typedUsername, password),
    );
    if (!member) throw new ApiError(401, 'INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');

    setSessionCookie(res, await this.sessions.start(member.id), this.config.sessionCookieSecure);
    return { member };
  }

  @Post('password')
  @HttpCode(HttpStatus.NO_CONTENT)
  async changePassword(@Member() member: CurrentMember, @Req() req: AuthenticatedRequest, @Body() body: unknown) {
    const { currentPassword, newPassword } = (body ?? {}) as Record<string, unknown>;
    if (typeof currentPassword !== 'string' || !currentPassword || typeof newPassword !== 'string' || !newPassword) {
      throw new ApiError(400, 'MISSING_PASSWORDS', 'กรอกรหัสผ่านเดิมและรหัสผ่านใหม่');
    }
    requireAcceptableNewPassword(newPassword);

    const confirmed = await this.loginThrottle.attempt(member.username, () =>
      authenticate(this.prisma, member.username, currentPassword),
    );
    if (!confirmed) throw new ApiError(400, 'WRONG_CURRENT_PASSWORD', 'รหัสผ่านเดิมไม่ถูกต้อง');

    await this.sessions.changePasswordAndEndOtherSessions(member.id, req.sessionToken, await hashPassword(newPassword));
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    await this.sessions.end(req.sessionToken);
    clearSessionCookie(res, this.config.sessionCookieSecure);
  }
}
