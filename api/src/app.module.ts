import { DynamicModule, Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { DatabaseDownFilter } from './database-down.filter';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { SessionsService } from './auth/sessions.service';
import { CLOCK, type Clock } from './clock';
import { AppConfig } from './config';
import { PrismaService } from './prisma.service';
import { StatusController } from './status/status.controller';

/** Shared by every module without importing it: config, database and the clock. */
@Global()
@Module({})
class CoreModule {
  static register(clock: Clock): DynamicModule {
    return {
      module: CoreModule,
      providers: [
        { provide: AppConfig, useFactory: () => AppConfig.fromEnv() },
        PrismaService,
        { provide: CLOCK, useValue: clock },
      ],
      exports: [AppConfig, PrismaService, CLOCK],
    };
  }
}

@Module({})
export class AppModule {
  static register(clock: Clock): DynamicModule {
    return {
      module: AppModule,
      imports: [CoreModule.register(clock)],
      controllers: [StatusController, AuthController],
      providers: [
        SessionsService,
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: DatabaseDownFilter },
      ],
    };
  }
}
