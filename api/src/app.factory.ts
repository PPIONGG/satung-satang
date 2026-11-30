import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { type Clock, systemClock } from './clock';

export async function createApp(options: { clock?: Clock } = {}): Promise<NestExpressApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.register(options.clock ?? systemClock),
    { logger: ['error', 'warn'], bodyParser: false },
  );
  acceptJsonBodiesOnlySoOtherSitesCannotPostForms(app);
  app.enableShutdownHooks();
  return app;
}

function acceptJsonBodiesOnlySoOtherSitesCannotPostForms(app: NestExpressApplication): void {
  app.useBodyParser('json');
}
