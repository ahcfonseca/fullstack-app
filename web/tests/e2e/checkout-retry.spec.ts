import { expect, test } from '@playwright/test';
import { productsResponseSchema } from '../../features/products/product.schema';
import { internalApiHeaders } from '../support/api-config';

test('recovers a confirmed order after its first response is lost', async ({ page, request }) => {
  async function readProduct() {
    const response = await request.get(
      'http://127.0.0.1:3101/products?q=E2E%20Retry%20Headphones',
      { headers: internalApiHeaders },
    );
    expect(response.status()).toBe(200);
    const catalog = productsResponseSchema.parse(await response.json());
    const product = catalog.items.find((item) => item.sku === 'E2E-RETRY');
    if (!product) throw new Error('The E2E retry product is missing.');
    return product;
  }

  expect((await readProduct()).stock).toBe(3);

  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('customer@example.com');
  await page.getByLabel('Password', { exact: true }).fill('E2EPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');

  await page.getByRole('button', {
    name: 'Add E2E Retry Headphones to bag', exact: true,
  }).click();
  await page.getByRole('button', {
    name: 'Shopping bag, 1 items', exact: true,
  }).click();
  await page.getByRole('link', { name: 'Go to checkout', exact: true }).click();
  await expect(page).toHaveURL('/checkout');

  let checkoutRequests = 0;

  await page.route('**/checkout', async (route) => {
    const intercepted = route.request();
    if (intercepted.method() !== 'POST' || !intercepted.headers()['next-action'] || !intercepted.postData()?.includes('idempotencyKey')) {
      await route.continue();
      return;
    }

    checkoutRequests++;
    if (checkoutRequests === 1) {
      // Let the server complete the purchase, then discard its response.
      const response = await route.fetch();
      expect(response.status()).toBe(200);
      await route.abort('failed');
      return;
    }

    await route.continue();
  });

  await page.getByRole('button', { name: 'Place order', exact: true }).click();

  const orderPanel = page.getByRole('region', { name: 'Place your order', exact: true });
  await expect(orderPanel.getByRole('alert')).toContainText('We could not confirm your order.');
  await expect(page.getByRole('heading', {
    name: 'E2E Retry Headphones', exact: true,
  })).toBeVisible();
  await expect(page.getByRole('button', {
    name: 'Remove E2E Retry Headphones from bag', exact: true,
  })).toBeDisabled();

  // Prove that the lost response happened after the stock reduction.
  expect((await readProduct()).stock).toBe(2);

  const retry = page.getByRole('button', { name: 'Retry same order', exact: true });
  await expect(retry).toBeEnabled();
  await retry.click();

  await expect(page.getByRole('heading', {
    name: 'Order confirmed.', exact: true,
  })).toBeVisible();
  await expect(page.getByText(/^Order #\d+$/)).toBeVisible();
  await expect(page.getByText('Total: $35.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Your bag is empty.', { exact: true })).toBeVisible();
  expect(checkoutRequests).toBe(2);
  expect((await readProduct()).stock).toBe(2);
});
