import type { ErrorRequestHandler } from 'express';
import { writeLog } from '../observability/logger.js';

export const errorHandler: ErrorRequestHandler = (
    error: unknown,
    request,
    response,
    next,
) => {
    if (response.headersSent) {
        next(error);
        return;
    }

    const errorType =
        typeof error === 'object' &&
            error !== null &&
            'type' in error
            ? error.type
            : undefined;

    if (errorType === 'entity.parse.failed') {
        response.status(400).json({
            error: 'Invalid JSON body.',
        });
        return;
    }

    if (errorType === 'entity.too.large') {
        response.status(413).json({
            error: 'Request body is too large.',
        });
        return;
    }

    writeLog('error', 'request_failed', {
        requestId: response.locals.requestId,
        method: request.method,
        route: request.route?.path ?? 'unmatched',
        status: 500,
    });

    response.status(500).json({
        error: 'Internal server error.',
    });
};
