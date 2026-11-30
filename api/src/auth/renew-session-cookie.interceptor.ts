import { type CallHandler, type ExecutionContext, Injectable, type NestInterceptor } from '@nestjs/common';
import type { Response } from 'express';
import { tap } from 'rxjs';
import type { AuthenticatedRequest } from './auth.guard';
import { setSessionCookie } from './session-cookie';

@Injectable()
export class RenewSessionCookieInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler) {
    const http = context.switchToHttp();
    const request = http.getRequest<Partial<AuthenticatedRequest>>();
    const response = http.getResponse<Response>();
    return next.handle().pipe(
      tap(() => {
        const handlerSetItsOwnCookie = response.hasHeader('Set-Cookie');
        if (request.sessionToken && !handlerSetItsOwnCookie) setSessionCookie(response, request.sessionToken);
      }),
    );
  }
}
