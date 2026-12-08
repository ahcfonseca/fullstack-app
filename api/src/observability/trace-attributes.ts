import type { Attributes } from '@opentelemetry/api';

const allowedAttributes = new Set([
    'http.request.method',
    'http.method',
    'http.route',
    'http.response.status_code',
    'http.status_code',
    'db.system.name',
    'db.system',
    'db.operation.name',
    'db.operation',
]);

const methods = new Set(['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'HEAD', 'OPTIONS', 'CONNECT', 'TRACE']);
const databaseOperations = new Set(['SELECT', 'INSERT', 'UPDATE', 'DELETE', 'BEGIN', 'COMMIT', 'ROLLBACK', 'CONNECT']);

function isAllowedValue(name: string, value: unknown): boolean {
    if (name === 'http.request.method' || name === 'http.method') {
        return typeof value === 'string' && methods.has(value);
    }
    if (name === 'http.response.status_code' || name === 'http.status_code') {
        return typeof value === 'number' && Number.isInteger(value) && value >= 100 && value <= 599;
    }
    if (name === 'http.route') {
        return typeof value === 'string' && value.length <= 200 && /^\/[A-Za-z0-9_/:.*{}()-]*$/.test(value);
    }
    if (name === 'db.system.name' || name === 'db.system') {
        return value === 'postgresql' || value === 'postgres';
    }
    return typeof value === 'string' && databaseOperations.has(value);
}

export function sanitizeTraceAttributes(
    attributes: Attributes,
): Attributes {
    return Object.fromEntries(
        Object.entries(attributes).filter(
            ([name, value]) => allowedAttributes.has(name) && isAllowedValue(name, value),
        ),
    );
}
