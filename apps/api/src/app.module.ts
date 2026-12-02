import { type DynamicModule, Global, Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR, Reflector } from '@nestjs/core';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AccessGuard } from './auth/access.guard.js';
import { LOGIN_THROTTLE } from './auth/auth.controller.js';
import { AuthModule } from './auth/auth.module.js';
import { AuditService } from './common/audit.service.js';
import { EnvelopeInterceptor, ErrorFilter } from './common/http.js';
import { APP_CONFIG, type AppConfig } from './config/config.js';
import { dataSourceOptions, forceUtcSessions } from './database/data-source.js';
import { HealthController } from './health/health.controller.js';
import { FEATURE_MODULES } from './modules/index.js';

@Global()
@Module({})
class CoreModule {
  static forRoot(config: AppConfig): DynamicModule {
    return {
      module: CoreModule,
      providers: [{ provide: APP_CONFIG, useValue: config }, AuditService],
      exports: [APP_CONFIG, AuditService],
    };
  }
}

/** Root module. Built from a validated config so tests can pass their own. */
export class AppModule {
  static forRoot(config: AppConfig): DynamicModule {
    const reflector = new Reflector();
    return {
      module: AppModule,
      imports: [
        CoreModule.forRoot(config),
        TypeOrmModule.forRootAsync({
          useFactory: () => ({ ...dataSourceOptions(config), retryAttempts: 3, retryDelay: 2000 }),
          dataSourceFactory: async (options) => {
            const { DataSource } = await import('typeorm');
            const ds = await new DataSource(options!).initialize();
            await forceUtcSessions(ds);
            return ds;
          },
        }),
        ThrottlerModule.forRoot({
          throttlers: [
            { name: 'default', ttl: 60_000, limit: config.RATE_LIMIT_PER_MINUTE },
            {
              // PRD: 5 attempts per minute per IP + login.
              name: 'login',
              ttl: 60_000,
              limit: config.RATE_LIMIT_LOGIN_PER_MINUTE,
              skipIf: (ctx) => !reflector.get<boolean>(LOGIN_THROTTLE, ctx.getHandler()),
              getTracker: (req) => `${req.ip}:${String(req.body?.login ?? req.body?.userId ?? '').toLowerCase()}`,
            },
          ],
        }),
        AuthModule,
        ...FEATURE_MODULES,
      ],
      controllers: [HealthController],
      providers: [
        // Guards run in this order: rate limit first, then authentication/branch/permission.
        { provide: APP_GUARD, useClass: ThrottlerGuard },
        { provide: APP_GUARD, useExisting: AccessGuard },
        { provide: APP_INTERCEPTOR, useClass: EnvelopeInterceptor },
        { provide: APP_FILTER, useClass: ErrorFilter },
      ],
    };
  }
}
