import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { type Clock, systemClock } from './clock';

/**
 * Build the app exactly as production runs it. Tests use this too, and may pass
 * their own clock; production always gets the system clock.
 */
export async function createApp(options: { clock?: Clock } = {}): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.register(options.clock ?? systemClock),
    // Nest parses HTML form bodies by default; turned off below.
    { logger: ['error', 'warn'], bodyParser: false },
  );
  // JSON bodies only. A form on another site can post form encodings without the
  // browser asking first, but not JSON, so requests the API acts on cannot be forged
  // from another site (login CSRF).
  app.useBodyParser('json');
  app.enableShutdownHooks();
  return app;
}
