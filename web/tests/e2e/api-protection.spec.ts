import { expect, test } from '@playwright/test';
import { internalApiHeaders } from '../support/api-config';

test('requires the internal key on the E2E API', async ({ request }) => {
    const url = 'http://127.0.0.1:3101/products';

    const missing = await request.get(url);
    expect(missing.status()).toBe(401);
    expect(await missing.json()).toEqual({
        error: 'Internal API authentication required.',
    });

    const incorrect = await request.get(url, {
        headers: { 'X-Internal-Api-Key': 'incorrect-key' },
    });
    expect(incorrect.status()).toBe(401);

    const authorized = await request.get(url, {
        headers: internalApiHeaders,
    });
    expect(authorized.status()).toBe(200);
});
