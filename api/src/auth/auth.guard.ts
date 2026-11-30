import {
  createParamDecorator,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request, Response } from 'express';
import { ApiError } from '../api-error';
import { readCookie, SESSION_COOKIE, SESSION_COOKIE_OPTIONS, SESSION_MS } from './session-cookie';
import type { CurrentMember } from '../members/member';
import { SessionsService } from './sessions.service';

const PUBLIC_ROUTE = 'auth:public';

/** Marks a route anyone may call. Only logging in should carry it. */
export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

type AuthenticatedRequest = Request & { member: CurrentMember };

/** The logged-in member of the request, in a controller method parameter. */
export const Member = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentMember =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().member,
);

/**
 * The session check on every route. It is registered as APP_GUARD, so a new
 * route that forgets to say anything still needs a session; only routes marked
 * @Public() skip it.
 */
@Injectable()
export class AuthGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly sessions: SessionsService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const isPublic = this.reflector.getAllAndOverride<boolean>(PUBLIC_ROUTE, [
      context.getHandler(),
      context.getClass(),
    ]);
    if (isPublic) return true;

    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    const token = readCookie(request.headers.cookie, SESSION_COOKIE);
    const member = token ? await this.sessions.resolve(token) : null;
    if (!member) throw new ApiError(401, 'NOT_LOGGED_IN', 'เข้าระบบก่อน แล้วลองอีกครั้ง');
    request.member = member;
    // The server pushed the session's end ahead; give the browser a cookie that lives as long.
    context
      .switchToHttp()
      .getResponse<Response>()
      .cookie(SESSION_COOKIE, token, { ...SESSION_COOKIE_OPTIONS, maxAge: SESSION_MS });
    return true;
  }
}
