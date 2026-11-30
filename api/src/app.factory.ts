import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { type Clock, systemClock } from './clock';

/**
 * Build the app exactly as production runs it. Tests use this too, and may pass
 * their own clock; production always gets the system clock.
 */
export async function createApp(options: { clock?: Clock } = {}): Promise<INestApplication> {
  const app = await NestFactory.create(AppModule.register(options.clock ?? systemClock), {
    logger: ['error', 'warn'],
  });
  app.enableShutdownHooks();
  return app;
}
