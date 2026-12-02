import {
  ArgumentsHost,
  Catch,
  type CallHandler,
  type ExceptionFilter,
  type ExecutionContext,
  HttpException,
  HttpStatus,
  Injectable,
  Logger,
  type NestInterceptor,
  StandardSchemaValidationPipe,
} from '@nestjs/common';
import type { StandardSchemaV1 } from '@standard-schema/spec';
import type { Response } from 'express';
import { map, type Observable } from 'rxjs';
import { QueryFailedError } from 'typeorm';
import { AppError, type ErrorCode, type ErrorDetail } from './errors.js';
import { requestContext } from './request-context.js';

/** Handlers return `new Paged(items, meta)` for list endpoints. */
export class Paged<T> {
  constructor(
    readonly items: T[],
    readonly meta: { page: number; pageSize: number; totalItems: number },
  ) {}
}

/** Wraps every success in `{ success: true, data, meta? }` (PRD §9.1). */
@Injectable()
export class EnvelopeInterceptor implements NestInterceptor {
  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    const res = context.switchToHttp().getResponse<Response>();
    return next.handle().pipe(
      map((data) => {
        if (res.statusCode === HttpStatus.NO_CONTENT) return undefined;
        if (data instanceof Paged) {
          const { page, pageSize, totalItems } = data.meta;
          return { success: true, data: data.items, meta: { page, pageSize, totalItems, totalPages: Math.ceil(totalItems / pageSize) } };
        }
        return { success: true, data: data ?? null };
      }),
    );
  }
}

/** zod / Standard Schema issues → 400 VALIDATION_ERROR with field paths like `lines[0].quantity`. */
export function validationPipe(): StandardSchemaValidationPipe {
  return new StandardSchemaValidationPipe({
    exceptionFactory: (issues: readonly StandardSchemaV1.Issue[]) =>
      new AppError(
        HttpStatus.BAD_REQUEST,
        'VALIDATION_ERROR',
        'Validation failed',
        issues.map((i) => ({ field: formatPath(i.path), message: i.message })),
      ),
  });
}

function formatPath(path: StandardSchemaV1.Issue['path']): string | undefined {
  if (!path?.length) return undefined;
  return path
    .map((p) => (typeof p === 'object' ? p.key : p))
    .reduce<string>((acc, key) => (typeof key === 'number' ? `${acc}[${key}]` : acc ? `${acc}.${String(key)}` : String(key)), '');
}

const STATUS_CODES: Record<number, ErrorCode> = {
  400: 'VALIDATION_ERROR',
  401: 'UNAUTHENTICATED',
  403: 'FORBIDDEN',
  404: 'NOT_FOUND',
  409: 'CONFLICT',
  422: 'VALIDATION_ERROR',
  429: 'RATE_LIMITED',
};

/** Turns every error into the API error envelope (docs/api/README.md §4). */
@Catch()
export class ErrorFilter implements ExceptionFilter {
  private readonly logger = new Logger('Error');

  catch(error: unknown, host: ArgumentsHost): void {
    const res = host.switchToHttp().getResponse<Response>();
    const requestId = requestContext.get()?.requestId;
    const { status, errorCode, message, details } = this.describe(error);
    if (status >= 500) this.logger.error(`${requestId ?? '-'} ${error instanceof Error ? error.stack : String(error)}`);
    if (res.headersSent) return;
    res.status(status).json({ success: false, message, errorCode, details, requestId });
  }

  private describe(error: unknown): { status: number; errorCode: ErrorCode; message: string; details: ErrorDetail[] } {
    if (error instanceof AppError) {
      return { status: error.getStatus(), errorCode: error.errorCode, message: error.message, details: error.details };
    }
    if (error instanceof QueryFailedError) {
      const driver = (error as QueryFailedError & { driverError?: { code?: string; sqlMessage?: string } }).driverError;
      switch (driver?.code) {
        case 'ER_DUP_ENTRY': {
          const key = /for key '(?:[\w]+\.)?([\w]+)'/.exec(driver.sqlMessage ?? '')?.[1];
          return { status: 409, errorCode: 'DUPLICATE', message: 'A record with the same unique value already exists', details: key ? [{ code: key, message: `Duplicate value for ${key}` }] : [] };
        }
        case 'ER_ROW_IS_REFERENCED_2':
        case 'ER_ROW_IS_REFERENCED':
          return { status: 409, errorCode: 'CONFLICT', message: 'This record is still used by other records', details: [] };
        case 'ER_NO_REFERENCED_ROW_2':
        case 'ER_NO_REFERENCED_ROW':
          return { status: 422, errorCode: 'VALIDATION_ERROR', message: 'A referenced record does not exist', details: [] };
        case 'ER_CHECK_CONSTRAINT_VIOLATED':
        case 'ER_CONSTRAINT_FAILED':
          return { status: 422, errorCode: 'VALIDATION_ERROR', message: 'A value is outside the allowed range', details: [] };
      }
    }
    if (error instanceof HttpException) {
      const status = error.getStatus();
      const body = error.getResponse();
      const message = typeof body === 'string' ? body : ((body as { message?: unknown }).message ?? error.message);
      return {
        status,
        errorCode: STATUS_CODES[status] ?? (status >= 500 ? 'INTERNAL_ERROR' : 'VALIDATION_ERROR'),
        message: Array.isArray(message) ? message.join('; ') : typeof message === 'string' ? message : JSON.stringify(message),
        details: [],
      };
    }
    return { status: 500, errorCode: 'INTERNAL_ERROR', message: 'Something went wrong. Please try again.', details: [] };
  }
}
