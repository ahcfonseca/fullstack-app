import { expect, test } from '@playwright/test';

test('signs in and places an order', async ({ page }) => {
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

  await expect(
    page.getByText('Total: $25.00', { exact: true }),
  ).toBeVisible();

  await expect(
    page.getByText('Your bag is empty.', { exact: true }),
  ).toBeVisible();
});
