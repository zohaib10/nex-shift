import { NestFactory } from '@nestjs/core';
import { ConsoleLogger, ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';

async function bootstrap() {
  // Production logs are JSON lines (timestamp, level, context, message), so
  // Better Stack can filter on fields. Locally they stay readable and coloured.
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create(AppModule, {
    logger: new ConsoleLogger({ json: production, colors: !production }),
  });

  // Browsers may call the API only from the web app. FRONTEND_URL is that
  // app; CORS_ORIGINS (comma-separated) adds others, e.g. a preview deploy.
  // The mobile app isn't a browser, so CORS doesn't apply to it.
  const origins = [
    process.env.FRONTEND_URL ?? 'http://localhost:3000',
    ...(process.env.CORS_ORIGINS ?? '').split(','),
  ]
    .map((o) => o.trim().replace(/\/$/, ''))
    .filter(Boolean);
  app.enableCors({
    origin: origins,
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
    credentials: true,
  });

  // Enable validation globally
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
