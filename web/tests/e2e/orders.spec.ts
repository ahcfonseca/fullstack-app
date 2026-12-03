import { expect, test } from '@playwright/test';

test('opens order history from the account menu', async ({ page }) => {
  await page.goto('/login');

  await page.getByLabel('Email', { exact: true })
    .fill('customer@example.com');
  await page.getByLabel('Password', { exact: true })
    .fill('E2EPassword123!');
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page).toHaveURL('/');

  await page.getByRole('button', { name: 'My account', exact: true }).click();

  const accountMenu = page.getByRole('dialog', {
    name: 'My account',
    exact: true,
  });
  await expect(accountMenu).toBeVisible();
  await accountMenu.getByRole('link', { name: /My orders/ }).click();

  await expect(page).toHaveURL('/orders');
  await expect(page.getByRole('heading', {
    name: 'My orders',
    exact: true,
  })).toBeVisible();
  await expect(page.getByRole('navigation', {
    name: 'Order history pagination',
  })).toContainText('Page 1');
});
