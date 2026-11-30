import { type ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

// Prisma error codes that mean "cannot talk to PostgreSQL", not "the query was wrong":
// P1001 cannot reach the server, P1002 timed out reaching it, P1017 server closed the connection.
const CONNECTION_CODES = new Set(['P1001', 'P1002', 'P1017']);

/**
 * When PostgreSQL cannot be reached, every route answers 503 with a Thai message
 * instead of a bare 500, so the web can say the system is not ready yet. Any
 * other database error goes on to Nest's usual handling (a logged 500).
 */
@Catch(Prisma.PrismaClientInitializationError, Prisma.PrismaClientKnownRequestError)
export class DatabaseDownFilter extends BaseExceptionFilter {
  private readonly logger = new Logger(DatabaseDownFilter.name);

  catch(error: Prisma.PrismaClientInitializationError | Prisma.PrismaClientKnownRequestError, host: ArgumentsHost) {
    const connectionLost =
      error instanceof Prisma.PrismaClientInitializationError || CONNECTION_CODES.has(error.code);
    if (!connectionLost) return super.catch(error, host);

    this.logger.warn(`Database unreachable: ${error.message}`);
    host.switchToHttp().getResponse<Response>().status(HttpStatus.SERVICE_UNAVAILABLE).json({
      code: 'DATABASE_DOWN',
      message: 'ระบบยังเชื่อมต่อฐานข้อมูลไม่ได้ ลองใหม่อีกครั้ง',
    });
  }
}
