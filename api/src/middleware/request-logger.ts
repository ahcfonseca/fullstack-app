import type { RequestHandler } from 'express';
import { randomUUID } from 'node:crypto';

export const requestLogger: RequestHandler = (request, response, next) => {
  const requestId = randomUUID();
  const startedAt = performance.now();

  response.locals.requestId = requestId;
  response.setHeader('X-Request-Id', requestId);

  response.once('finish', () => {
    console.info(JSON.stringify({
      timestamp: new Date().toISOString(),
      level: 'info',
      event: 'request_completed',
      requestId,
      method: request.method,
      route: request.route?.path ?? 'unmatched',
      status: response.statusCode,
      durationMs: Number((performance.now() - startedAt).toFixed(2)),
    }));
  });

  next();
};
