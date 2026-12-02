import { Global, Module } from '@nestjs/common';
import { JwtModule } from '@nestjs/jwt';
import { APP_CONFIG, type AppConfig } from '../config/config.js';
import { AccessGuard } from './access.guard.js';
import { AccessService } from './access.service.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { TokensService } from './tokens.service.js';

@Global()
@Module({
  imports: [
    JwtModule.registerAsync({
      inject: [APP_CONFIG],
      useFactory: (config: AppConfig) => ({
        secret: config.JWT_ACCESS_SECRET,
        signOptions: { algorithm: 'HS256', issuer: 'smart-bakery' },
        verifyOptions: { algorithms: ['HS256'], issuer: 'smart-bakery' },
      }),
    }),
  ],
  controllers: [AuthController],
  providers: [AccessService, TokensService, AuthService, AccessGuard],
  exports: [AccessService, AuthService, TokensService, AccessGuard],
})
export class AuthModule {}
