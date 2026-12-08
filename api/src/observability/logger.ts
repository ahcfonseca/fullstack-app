import { isSpanContextValid, trace } from '@opentelemetry/api';

type LogDetails = {
    requestId?: string;
    orderId?: number;
    method?: string;
    route?: string;
    status?: number;
    durationMs?: number;
    errorCode?: string;
};

export function writeLog(
    level: 'info' | 'error',
    event: string,
    details: LogDetails = {},
) {
    const spanContext = trace.getActiveSpan()?.spanContext();

    const message = JSON.stringify({
        ...details,
        ...(spanContext && isSpanContextValid(spanContext)
            ? { traceId: spanContext.traceId }
            : {}),
        timestamp: new Date().toISOString(),
        level,
        event,
        service: 'api',
        environment: process.env.NODE_ENV ?? 'development',
    });

    if (level === 'error') {
        console.error(message);
        return;
    }

    console.info(message);
}
