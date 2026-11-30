import { Body, Controller, Get, HttpCode, HttpStatus, Post, Req, Res } from '@nestjs/common';
import type { Request, Response } from 'express';
import { ApiError } from '../api-error';
import { authenticate } from '../members/authenticate';
import type { CurrentMember } from '../members/member';
import { PrismaService } from '../prisma.service';
import { Member, Public } from './auth.guard';
import { readCookie, SESSION_COOKIE, SESSION_COOKIE_OPTIONS, SESSION_MS } from './session-cookie';
import { SessionsService } from './sessions.service';

@Controller('auth')
export class AuthController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly sessions: SessionsService,
  ) {}

  /** GET /auth/me: who is logged in. */
  @Get('me')
  me(@Member() member: CurrentMember) {
    return { member };
  }

  /** POST /auth/login: check the username and password, then start a session in a cookie. */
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

    const token = await this.sessions.start(member.id);
    res.cookie(SESSION_COOKIE, token, { ...SESSION_COOKIE_OPTIONS, maxAge: SESSION_MS });
    return { member };
  }

  /** POST /auth/logout: end this device's session and clear its cookie. */
  @Post('logout')
  @HttpCode(HttpStatus.NO_CONTENT)
  async logout(@Req() req: Request, @Res({ passthrough: true }) res: Response) {
    // The guard has already checked that this cookie belongs to a live session.
    const token = readCookie(req.headers.cookie, SESSION_COOKIE);
    if (token) await this.sessions.end(token);
    // Drop the renewed cookie the guard set on the way in, so the reply only clears it.
    res.removeHeader('Set-Cookie');
    res.clearCookie(SESSION_COOKIE, SESSION_COOKIE_OPTIONS);
  }
}
