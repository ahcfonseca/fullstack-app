import { expect, test } from '@playwright/test';

test('creates a wishlist and adds and removes a product', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('customer@example.com');
  await page.getByLabel('Password', { exact: true }).fill('E2EPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/wishlists');
  await page.getByLabel('Wishlist name', { exact: true }).fill('Browser favorites');
  await page.getByRole('button', { name: 'Create wishlist', exact: true }).click();
  await page.getByRole('link', { name: /Browser favorites/ }).click();
  await page.getByLabel('Product', { exact: true }).selectOption({ label: 'E2E Headphones' });
  await page.getByRole('button', { name: 'Save product', exact: true }).click();
  await expect(page.getByRole('heading', { name: 'E2E Headphones', exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('heading', { name: 'E2E Headphones', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Remove product', exact: true }).click();
  await expect(page.getByText('This wishlist is empty.', { exact: true })).toBeVisible();
  await page.getByRole('link', { name: 'Back to wishlists', exact: true }).click();
  await page.getByRole('button', { name: 'Delete wishlist', exact: true }).click();
  await expect(page.getByText('You have no wishlists yet.', { exact: true })).toBeVisible();
});
