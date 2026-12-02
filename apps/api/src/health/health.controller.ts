import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { DataSource } from 'typeorm';
import { Public } from '../auth/decorators.js';

/** GET /health: liveness/readiness for Docker, Nginx or a quick browser check. */
@Controller('health')
export class HealthController {
  constructor(private readonly ds: DataSource) {}

  @Public()
  @Get()
  async health(@Res({ passthrough: true }) res: Response) {
    let database = 'ok';
    try {
      await this.ds.query('SELECT 1');
    } catch {
      database = 'down';
      res.status(HttpStatus.SERVICE_UNAVAILABLE);
    }
    return {
      status: database === 'ok' ? 'ok' : 'down',
      version: process.env.npm_package_version ?? '0.1.0',
      checks: { database, redis: 'not-configured', queue: 'not-configured', storage: 'not-configured', llm: 'not-configured' },
    };
  }
}
