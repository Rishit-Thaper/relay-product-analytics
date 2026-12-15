import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { requestValidation } from './shared/validation/validation';

export async function createApp(logger = true) {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule, { bodyParser: false, abortOnError: false, logger: logger ? undefined : false },
  );
  app.useGlobalPipes(requestValidation());
  app.useBodyParser('json', { limit: '256kb' });
  app.enableCors({
    methods: ['GET', 'POST'],
    allowedHeaders: ['Content-Type', 'Authorization'],
    exposedHeaders: ['Retry-After'],
  });
  return app;
}

async function start() {
  const port = Number(process.env.PORT ?? 4000);
  const app = await createApp();
  app.enableShutdownHooks();
  await app.listen(port, '0.0.0.0');
}

if (require.main === module) {
  start().catch(error => {
    console.error('Could not start API', error.message);
    process.exitCode = 1;
  });
}
