import {
  createParamDecorator,
  Injectable,
  SetMetadata,
  type CanActivate,
  type ExecutionContext,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { Request } from 'express';
import { ApiError } from '../api-error';
import type { CurrentMember } from '../members/member';
import { readCookie, SESSION_COOKIE } from './session-cookie';
import { SessionsService } from './sessions.service';

const PUBLIC_ROUTE = 'auth:public';

export const Public = () => SetMetadata(PUBLIC_ROUTE, true);

export type AuthenticatedRequest = Request & { member: CurrentMember; sessionToken: string };

export const Member = createParamDecorator(
  (_data: unknown, context: ExecutionContext): CurrentMember =>
    context.switchToHttp().getRequest<AuthenticatedRequest>().member,
);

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
    if (!token || !member) throw new ApiError(401, 'NOT_LOGGED_IN', 'เข้าระบบก่อน แล้วลองอีกครั้ง');
    request.member = member;
    request.sessionToken = token;
    return true;
  }
}
