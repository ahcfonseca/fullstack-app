import { expect, test } from '@playwright/test';

test('redirects unauthenticated visitors from product administration to sign in', async ({ page }) => {
  await page.goto('/admin/products');

  await expect(page).toHaveURL('/login');
  await expect(page.getByRole('heading', {
    name: 'Welcome back.',
    exact: true,
  })).toBeVisible();
});

test('prevents a customer from opening product administration', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('customer@example.com');
  await page.getByLabel('Password', { exact: true }).fill('E2EPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/admin/products');
  await expect(page.getByRole('heading', { name: 'Product administration', exact: true })).toHaveCount(0);
  await expect(page.getByText('This page could not be found.', { exact: true })).toBeVisible();
});

test('allows an administrator to create, edit, and deactivate a product', async ({ page }) => {
  await page.goto('/login');
  await page.getByLabel('Email', { exact: true }).fill('admin@example.com');
  await page.getByLabel('Password', { exact: true }).fill('E2EPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();
  await expect(page).toHaveURL('/');
  await page.goto('/admin/products');
  const create = page.getByRole('region', { name: 'New product', exact: true });
  await create.getByLabel('SKU', { exact: true }).fill('E2E-ADMIN-PRODUCT');
  await create.getByLabel('Product name', { exact: true }).fill('Admin test speaker');
  await create.getByLabel('Price in cents', { exact: true }).fill('4200');
  await create.getByLabel('Initial stock', { exact: true }).fill('4');
  await create.getByRole('button', { name: 'Create product', exact: true }).click();
  await expect(create.getByText('Product saved.', { exact: true })).toBeVisible();
  const card = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Admin test speaker', exact: true }) });
  await card.getByText('Edit product', { exact: true }).click();
  await card.getByLabel('Product name', { exact: true }).fill('Updated admin speaker');
  await card.getByLabel('Active', { exact: true }).uncheck();
  await card.getByRole('button', { name: 'Save product', exact: true }).click();
  const updated = page.getByRole('listitem').filter({ has: page.getByRole('heading', { name: 'Updated admin speaker', exact: true }) });
  await expect(updated).toContainText('Inactive');
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Add Updated admin speaker to bag', exact: true })).toHaveCount(0);
});
