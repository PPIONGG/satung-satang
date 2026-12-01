import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { tap } from 'rxjs';
import { AppConfig } from '../config';
import type { AuthenticatedRequest } from './auth.guard';
import { setSessionCookie } from './session-cookie';

@Injectable()
export class RenewSessionCookieInterceptor implements NestInterceptor {
  constructor(private readonly config: AppConfig) {}

  intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const request = http.getRequest<Partial<AuthenticatedRequest>>();
    const response = http.getResponse<Response>();
    return next.handle().pipe(
      tap(() => {
        const handlerSetItsOwnCookie = response.hasHeader('Set-Cookie');
        if (request.sessionToken && !handlerSetItsOwnCookie) setSessionCookie(response, request.sessionToken, this.config.sessionCookieSecure);
      }),
    );
  }
}
