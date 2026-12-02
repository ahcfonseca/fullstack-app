import type { RequestHandler } from 'express';
import { createHash, timingSafeEqual } from 'node:crypto';

export function requireInternalApiKey(internalApiKey: string): RequestHandler {
  const expectedKeyHash = createHash('sha256').update(internalApiKey).digest();

  return (request, response, next) => {
    const suppliedKey = request.get('X-Internal-Api-Key');
    const suppliedKeyHash = createHash('sha256').update(suppliedKey ?? '').digest();
    const matches = timingSafeEqual(expectedKeyHash, suppliedKeyHash);

    if (!suppliedKey || !matches) {
      response.status(401).json({
        error: 'Internal API authentication required.',
      });
      return;
    }

    next();
  };
}
