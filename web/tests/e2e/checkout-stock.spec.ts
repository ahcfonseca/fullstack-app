import { expect, test } from '@playwright/test';
import { loginResponseSchema } from '../../features/auth/login.schema';
import { productsResponseSchema } from '../../features/products/product.schema';
import { internalApiHeaders } from '../support/api-config';

test('preserves the bag when another order consumes the last unit', async ({ page, request }) => {
  const apiUrl = 'http://127.0.0.1:3101';
  const credentials = {
    email: 'customer@example.com',
    password: 'E2EPassword123!',
  };

  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill(credentials.email);
  await page.getByLabel('Password', { exact: true }).fill(credentials.password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');

  await page.getByRole('button', {
    name: 'Add E2E Last Unit to bag', exact: true,
  }).click();
  await page.getByRole('button', {
    name: 'Shopping bag, 1 items', exact: true,
  }).click();
  await page.getByRole('link', { name: 'Go to checkout', exact: true }).click();
  await expect(page).toHaveURL('/checkout');

  // Complete another purchase after the browser has loaded its bag.
  const catalogResponse = await request.get(`${apiUrl}/products?q=E2E%20Last%20Unit`, {
    headers: internalApiHeaders,
  });
  expect(catalogResponse.status()).toBe(200);
  const catalog = productsResponseSchema.parse(await catalogResponse.json());
  const product = catalog.items.find((item) => item.sku === 'E2E-LAST-UNIT');
  if (!product) throw new Error('The E2E stock conflict product is missing.');
  expect(product.stock).toBe(1);

  const loginResponse = await request.post(`${apiUrl}/login`, {
    headers: {
      ...internalApiHeaders,
      'X-Login-Origin': '127.0.0.1',
    },
    data: credentials,
  });
  expect(loginResponse.status()).toBe(200);
  const { token } = loginResponseSchema.parse(await loginResponse.json());
  const competingOrder = await request.post(`${apiUrl}/orders`, {
    headers: { ...internalApiHeaders, Authorization: `Bearer ${token}` },
    data: { items: [{ productId: product.id, quantity: 1 }] },
  });
  expect(competingOrder.status()).toBe(201);

  await page.getByRole('button', { name: 'Place order', exact: true }).click();

  await expect(
    page.getByRole('region', { name: 'Place your order', exact: true })
      .getByRole('alert'),
  ).toHaveText(
    'Some products are unavailable or have insufficient stock. Review your bag.',
  );
  await expect(page.getByRole('heading', {
    name: 'E2E Last Unit', exact: true,
  })).toBeVisible();
  await expect(page.getByText('Subtotal: $10.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Your bag is empty.', { exact: true })).toHaveCount(0);
  await expect(page.getByRole('heading', {
    name: 'Order confirmed.', exact: true,
  })).toHaveCount(0);

  const removeButton = page.getByRole('button', {
    name: 'Remove E2E Last Unit from bag', exact: true,
  });
  await expect(removeButton).toBeEnabled();
  await expect(page.getByRole('button', { name: 'Place order', exact: true })).toBeEnabled();

  await removeButton.click();
  await expect(page.getByText('Your bag is empty.', { exact: true })).toBeVisible();
});
