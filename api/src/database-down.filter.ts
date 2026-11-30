import { type ArgumentsHost, Catch, HttpStatus, Logger } from '@nestjs/common';
import { BaseExceptionFilter } from '@nestjs/core';
import { Prisma } from '@prisma/client';
import type { Response } from 'express';

const PRISMA_CANNOT_REACH_SERVER = 'P1001';
const PRISMA_TIMED_OUT_REACHING_SERVER = 'P1002';
const PRISMA_SERVER_CLOSED_CONNECTION = 'P1017';
const CONNECTION_CODES = new Set([
  PRISMA_CANNOT_REACH_SERVER,
  PRISMA_TIMED_OUT_REACHING_SERVER,
  PRISMA_SERVER_CLOSED_CONNECTION,
]);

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
