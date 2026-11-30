import 'server-only';

export function createApiHeaders(
    initialHeaders?: HeadersInit,
): Headers {
    const headers = new Headers(initialHeaders);
    const internalApiKey = process.env.API_INTERNAL_KEY;

    if (internalApiKey) {
        headers.set('X-Internal-Api-Key', internalApiKey);
    }

    return headers;
}
