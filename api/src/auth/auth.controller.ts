import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { ApiError } from '../api-error';
import { authenticate } from '../members/authenticate';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { type AuthenticatedRequest, Member, Public } from './auth.guard';
import { clearSessionCookie, setSessionCookie } from './session-cookie';
import { SessionsService } from './sessions.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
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

    const member = await authenticate(this.prisma, username, password);
    if (!member) throw new ApiError(401, 'INVALID_CREDENTIALS', 'ชื่อผู้ใช้หรือรหัสผ่านไม่ถูกต้อง');

    setSessionCookie(res, await this.sessions.start(member.id));
    return { member };
  }

  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: AuthenticatedRequest, @Res({ passthrough: true }) res: Response) {
    await this.sessions.end(req.sessionToken);
    clearSessionCookie(res);
  }
}
