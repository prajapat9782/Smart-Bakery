import { HttpException, HttpStatus } from '@nestjs/common';

/** Error codes from docs/api/openapi.yaml#/components/schemas/ErrorCode. */
export type ErrorCode =
  | 'VALIDATION_ERROR' | 'UNAUTHENTICATED' | 'INVALID_CREDENTIALS' | 'ACCOUNT_LOCKED' | 'TOKEN_EXPIRED'
  | 'FORBIDDEN' | 'BRANCH_ACCESS_DENIED' | 'NOT_FOUND' | 'CONFLICT' | 'VERSION_CONFLICT' | 'DUPLICATE'
  | 'INVALID_STATE_TRANSITION' | 'IDEMPOTENCY_KEY_REQUIRED' | 'IDEMPOTENCY_KEY_REUSED' | 'IDEMPOTENCY_IN_PROGRESS'
  | 'INSUFFICIENT_STOCK' | 'BATCH_EXPIRED' | 'BATCH_QUARANTINED' | 'PRODUCT_NOT_SELLABLE' | 'UNIT_CONVERSION_NOT_FOUND'
  | 'PAYMENT_MISMATCH' | 'CREDIT_NOT_ALLOWED' | 'CREDIT_LIMIT_EXCEEDED' | 'DISCOUNT_LIMIT_EXCEEDED'
  | 'CASH_SESSION_REQUIRED' | 'CASH_SESSION_ALREADY_OPEN' | 'REFUND_EXCEEDS_SALE' | 'CANCELLATION_WINDOW_CLOSED'
  | 'DUPLICATE_SUPPLIER_INVOICE' | 'RECEIPT_EXCEEDS_ORDER' | 'RECIPE_VERSION_LOCKED' | 'RECIPE_NOT_ACTIVE'
  | 'APPROVAL_REQUIRED' | 'SELF_APPROVAL_NOT_ALLOWED' | 'PERIOD_LOCKED' | 'FILE_REJECTED' | 'INSUFFICIENT_DATA'
  | 'AI_PROVIDER_UNAVAILABLE' | 'AI_ACTION_NOT_ALLOWED' | 'RECOMMENDATION_EXPIRED' | 'RATE_LIMITED' | 'INTERNAL_ERROR';

export interface ErrorDetail {
  field?: string;
  code?: string;
  message: string;
  context?: Record<string, unknown>;
}

/** Every business error thrown by services. The filter turns it into the API error envelope. */
export class AppError extends HttpException {
  constructor(
    status: HttpStatus,
    readonly errorCode: ErrorCode,
    message: string,
    readonly details: ErrorDetail[] = [],
  ) {
    super(message, status);
  }
}

export const notFound = (what = 'Resource') => new AppError(HttpStatus.NOT_FOUND, 'NOT_FOUND', `${what} not found`);
export const forbidden = (message = "You don't have permission to do this") =>
  new AppError(HttpStatus.FORBIDDEN, 'FORBIDDEN', message);
export const unauthenticated = (code: ErrorCode = 'UNAUTHENTICATED', message = 'Sign in required') =>
  new AppError(HttpStatus.UNAUTHORIZED, code, message);
export const conflict = (code: ErrorCode, message: string, details: ErrorDetail[] = []) =>
  new AppError(HttpStatus.CONFLICT, code, message, details);
export const unprocessable = (code: ErrorCode, message: string, details: ErrorDetail[] = []) =>
  new AppError(HttpStatus.UNPROCESSABLE_ENTITY, code, message, details);
export const badRequest = (message: string, details: ErrorDetail[] = []) =>
  new AppError(HttpStatus.BAD_REQUEST, 'VALIDATION_ERROR', message, details);
