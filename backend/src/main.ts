import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module';
import { AppLogger } from './common/app-logger';

async function bootstrap() {
  // Production logs are JSON lines (timestamp, level, context, message, and
  // the requestId of the request that wrote them), so Better Stack can filter
  // on fields. Locally they stay readable and coloured.
  const production = process.env.NODE_ENV === 'production';
  const app = await NestFactory.create(AppModule, {
    logger: new AppLogger({ json: production, colors: !production }),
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
    // The web app may read the id of a request, to quote it when something fails.
    exposedHeaders: ['X-Request-Id'],
  });

  // Enable validation globally
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  // Run shutdown hooks on SIGTERM (Render's deploys and restarts): flush
  // queued events and disconnect from Kafka cleanly.
  app.enableShutdownHooks();

  await app.listen(process.env.PORT ?? 3001);
}
void bootstrap();
