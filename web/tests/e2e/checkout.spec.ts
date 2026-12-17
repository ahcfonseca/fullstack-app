import { expect, test } from '@playwright/test';

test('signs in, places an order, and views its details from history', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('Email', { exact: true })
    .fill('customer@example.com');

  await page.getByLabel('Password', { exact: true })
    .fill('E2EPassword123!');

  await page.getByRole('button', {
    name: 'Sign in',
    exact: true,
  }).click();

  await expect(page).toHaveURL('/');

  await page.getByRole('button', {
    name: 'Add E2E Headphones to bag',
    exact: true,
  }).click();

  await page.getByRole('button', {
    name: 'Shopping bag, 1 items',
    exact: true,
  }).click();

  await page.getByRole('link', {
    name: 'Go to checkout',
    exact: true,
  }).click();

  await expect(page).toHaveURL('/checkout');
  await expect(page.getByRole('link', { name: 'Sign in to your account' })).toHaveCount(0);

  await page.getByRole('button', {
    name: 'Place order',
    exact: true,
  }).click();

  await expect(
    page.getByRole('heading', {
      name: 'Order confirmed.',
      exact: true,
    }),
  ).toBeVisible();

  await expect(page.getByText(/^Order #\d+$/)).toBeVisible();
  const orderLabel = (await page.getByText(/^Order #\d+$/).innerText()).trim();
  const orderId = orderLabel.replace('Order #', '');

  await expect(
    page.getByText('Total: $25.00', { exact: true }),
  ).toBeVisible();

  await expect(
    page.getByText('Your bag is empty.', { exact: true }),
  ).toBeVisible();

  await page.goto('/orders');
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();

  const orderCard = page.getByRole('listitem').filter({
    has: page.getByRole('heading', { name: orderLabel, exact: true }),
  });
  await expect(orderCard.getByText('Payment: Pending', { exact: true })).toBeVisible();
  await orderCard.getByRole('link', { name: /View order/ }).click();

  await expect(page).toHaveURL(`/orders/${orderId}`);
  await expect(page.getByRole('banner')).toBeVisible();
  await expect(page.getByRole('contentinfo')).toBeVisible();
  await expect(page.getByRole('region', { name: 'Order summary' })).toBeVisible();
  await expect(page.getByRole('heading', {
    name: orderLabel,
    exact: true,
  })).toBeVisible();
  await expect(page.getByRole('heading', {
    name: 'E2E Headphones',
    exact: true,
  })).toBeVisible();
  await expect(page.getByText('Quantity: 1', { exact: true })).toBeVisible();
  await expect(page.getByText('Payment: Pending', { exact: true })).toBeVisible();
  await expect(page.getByText('Unit price: $25.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Subtotal: $25.00', { exact: true })).toBeVisible();
  await expect(page.getByText('Total: $25.00', { exact: true })).toBeVisible();

  await page.getByRole('link', { name: 'Back to my orders', exact: true }).click();
  await expect(page).toHaveURL('/orders');
});
