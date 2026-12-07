import { DynamicModule, Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { RenewSessionCookieInterceptor } from './auth/renew-session-cookie.interceptor';
import { DatabaseDownFilter } from './database-down.filter';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { BudgetsController } from './budgets/budgets.controller';
import { FoodBudgetController } from './budgets/food-budget.controller';
import { CategoriesController } from './categories/categories.controller';
import { EntriesController } from './entries/entries.controller';
import { FixedCostsController } from './fixed-costs/fixed-costs.controller';
import { MembersController } from './members/members.controller';
import { LoginThrottleService } from './auth/login-throttle.service';
import { SessionsService } from './auth/sessions.service';
import { CycleSummaryController } from './cycle-summary/cycle-summary.controller';
import { CLOCK, type Clock } from './clock';
import { AppConfig } from './config';
import { PrismaService } from './prisma.service';
import { RecurringEntriesController } from './recurring-entries/recurring-entries.controller';
import { YearSummaryController } from './year-summary/year-summary.controller';
import { SettingsController } from './settings/settings.controller';
import { StatusController } from './status/status.controller';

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
      controllers: [StatusController, AuthController, CategoriesController, EntriesController, MembersController, CycleSummaryController, BudgetsController, FoodBudgetController, YearSummaryController, SettingsController, RecurringEntriesController, FixedCostsController],
      providers: [
        SessionsService,
        LoginThrottleService,
        { provide: APP_GUARD, useClass: AuthGuard },
        { provide: APP_FILTER, useClass: DatabaseDownFilter },
        { provide: APP_INTERCEPTOR, useClass: RenewSessionCookieInterceptor },
      ],
    };
  }
}
