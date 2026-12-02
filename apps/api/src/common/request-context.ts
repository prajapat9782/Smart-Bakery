import { AsyncLocalStorage } from 'node:async_hooks';
import { randomUUID } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

/** Per-request facts that services (audit log, error log) need without passing them around. */
export interface RequestContext {
  requestId: string;
  ip: string | null;
  userId?: string;
  branchId?: string | null;
}

const storage = new AsyncLocalStorage<RequestContext>();

export const requestContext = {
  get: (): RequestContext | undefined => storage.getStore(),
  run: <T>(ctx: RequestContext, fn: () => T): T => storage.run(ctx, fn),
};

const REQUEST_ID = /^[A-Za-z0-9._-]{8,64}$/;

/** Express middleware: assigns X-Request-Id and opens the context for the request. */
export function requestContextMiddleware(req: Request, res: Response, next: NextFunction): void {
  const incoming = req.header('x-request-id');
  const requestId = incoming && REQUEST_ID.test(incoming) ? incoming : `req_${randomUUID().replace(/-/g, '')}`;
  res.setHeader('X-Request-Id', requestId);
  storage.run({ requestId, ip: req.ip ?? null }, next);
}
