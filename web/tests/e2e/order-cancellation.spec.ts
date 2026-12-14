import { randomUUID } from 'node:crypto';
import { expect, test, type APIRequestContext, type Page } from '@playwright/test';
import { internalApiHeaders } from '../support/api-config';

const apiUrl = 'http://127.0.0.1:3101';

async function prepareOrder(request: APIRequestContext, page: Page) {
    const suffix = randomUUID();
    const email = `cancel-${suffix}@example.com`;
    const password = 'CancellationPassword123!';
    const registered = await request.post(`${apiUrl}/users`, {
        headers: { ...internalApiHeaders, 'X-Registration-Origin': '192.0.2.230' },
        data: { email, password },
    });
    expect(registered.status()).toBe(201);
    const admin = await request.post(`${apiUrl}/login`, {
        headers: { ...internalApiHeaders, 'X-Login-Origin': '192.0.2.231' },
        data: { email: 'admin@example.com', password: 'E2EPassword123!' },
    });
    expect(admin.status()).toBe(200);
    const adminHeaders = { ...internalApiHeaders, Authorization: `Bearer ${(await admin.json()).token}` };
    const product = await request.post(`${apiUrl}/products`, {
        headers: adminHeaders,
        data: { sku: `CANCEL-${suffix}`, name: `Cancellation ${suffix}`, priceCents: 1000,
            stock: 3, category: 'audio', description: 'Cancellation test product.',
            imageUrl: '/images/Studio%20One%20product%20image.png' },
    });
    expect(product.status()).toBe(201);
    const productId = (await product.json()).id;
    const signedIn = await request.post(`${apiUrl}/login`, {
        headers: { ...internalApiHeaders, 'X-Login-Origin': '192.0.2.232' },
        data: { email, password },
    });
    expect(signedIn.status()).toBe(200);
    const customerHeaders = { ...internalApiHeaders, Authorization: `Bearer ${(await signedIn.json()).token}` };
    const created = await request.post(`${apiUrl}/orders`, {
        headers: customerHeaders, data: { items: [{ productId, quantity: 2 }] },
    });
    expect(created.status()).toBe(201);
    const orderId = (await created.json()).id;
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL('/');
    await page.goto(`/orders/${orderId}`);
    await expect(page.getByRole('heading', { name: `Order #${orderId}`, exact: true })).toBeVisible();
    return { orderId, productId, adminHeaders, customerHeaders, query: `Cancellation ${suffix}` };
}

test('confirms cancellation, restores stock once, and retains order history', async ({ page, request }) => {
    const { orderId, productId, customerHeaders, query } = await prepareOrder(request, page);
    await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
    await page.getByRole('button', { name: 'Keep order', exact: true }).click();
    await expect(page.getByText('Order status: Placed', { exact: true })).toBeVisible();
    await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
    await page.getByRole('button', { name: 'Confirm cancellation', exact: true }).click();
    await expect(page.getByText('Order status: Cancelled', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel order', exact: true })).toHaveCount(0);
    await page.reload();
    await expect(page.getByText('Order status: Cancelled', { exact: true })).toBeVisible();
    await expect(page.getByText('Total: $20.00', { exact: true })).toBeVisible();
    const repeated = await request.post(`${apiUrl}/orders/${orderId}/cancel`, { headers: customerHeaders });
    expect(repeated.status()).toBe(204);
    const catalog = await request.get(`${apiUrl}/products`, { headers: internalApiHeaders, params: { q: query } });
    expect(catalog.status()).toBe(200);
    expect((await catalog.json()).items.find((item: { id: number }) => item.id === productId).stock).toBe(3);
    await page.getByRole('link', { name: 'Back to my orders', exact: true }).click();
    await expect(page.getByRole('listitem').filter({
        has: page.getByRole('heading', { name: `Order #${orderId}`, exact: true }),
    }).getByText('Order status: Cancelled', { exact: true })).toBeVisible();
});

test('does not offer cancellation for a paid order', async ({ page, request }) => {
    const { orderId, adminHeaders } = await prepareOrder(request, page);
    const payment = await request.post(`${apiUrl}/payments/simulate`, {
        headers: adminHeaders, data: { eventId: `browser-paid-${orderId}`, orderId },
    });
    expect(payment.status()).toBe(204);
    await page.reload();
    await expect(page.getByText('Payment: Paid', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel order', exact: true })).toHaveCount(0);
});

test('refreshes the order when payment wins while cancellation confirmation is open', async ({ page, request }) => {
    const { orderId, adminHeaders } = await prepareOrder(request, page);
    await page.getByRole('button', { name: 'Cancel order', exact: true }).click();
    const payment = await request.post(`${apiUrl}/payments/simulate`, {
        headers: adminHeaders, data: { eventId: `browser-race-${orderId}`, orderId },
    });
    expect(payment.status()).toBe(204);
    await page.getByRole('button', { name: 'Confirm cancellation', exact: true }).click();
    await expect(page.getByText('Payment: Paid', { exact: true })).toBeVisible();
    await expect(page.getByText('Order status: Placed', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel order', exact: true })).toHaveCount(0);
});

test('shows expired reservations in history and details without a cancellation button', async ({ page }) => {
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill('expired-order@example.com');
    await page.getByLabel('Password', { exact: true }).fill('E2EPassword123!');
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL('/');
    await page.goto('/orders');
    await expect(page.getByText('Order status: Expired', { exact: true })).toBeVisible();
    await page.getByRole('link', { name: /View order/ }).click();
    await expect(page.getByText('Order status: Expired', { exact: true })).toBeVisible();
    await expect(page.getByText('The reservation expired. Its items have been returned to stock.', { exact: true })).toBeVisible();
    await expect(page.getByRole('button', { name: 'Cancel order', exact: true })).toHaveCount(0);
});
