import type { INestApplication } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import cookieParser from 'cookie-parser';
import { AppModule } from './app.module.js';
import { validationPipe } from './common/http.js';
import { requestContextMiddleware } from './common/request-context.js';
import type { AppConfig } from './config/config.js';

/** Builds the configured app (used by main.ts and by the e2e tests). */
export async function createApp(config: AppConfig, options: { logger?: false } = {}): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(
    AppModule.forRoot(config),
    options.logger === false ? { logger: false } : {},
  );
  app.setGlobalPrefix('api/v1');
  // Behind Nginx/XAMPP-Apache proxies the client IP comes from X-Forwarded-For.
  app.set('trust proxy', 'loopback');
  app.use(requestContextMiddleware);
  app.use(cookieParser());
  app.enableCors({
    origin: config.corsOrigins,
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization', 'X-Branch-Id', 'X-Client-Type', 'X-CSRF-Token', 'Idempotency-Key', 'X-Request-Id'],
    exposedHeaders: ['X-Request-Id', 'Retry-After'],
  });
  app.useGlobalPipes(validationPipe());
  app.enableShutdownHooks();
  return app;
}
