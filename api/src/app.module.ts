import { DynamicModule, Global, Module } from '@nestjs/common';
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
      controllers: [StatusController],
    };
  }
}
