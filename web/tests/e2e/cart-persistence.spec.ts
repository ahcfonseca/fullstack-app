import { expect, test } from '@playwright/test';
import { internalApiHeaders } from '../support/api-config';

test('recovers the saved bag after sign out and sign in', async ({ page, request }) => {
  const email = 'persistent-bag@example.com';
  const password = 'PersistentBagPassword123!';
  const registered = await request.post('http://127.0.0.1:3101/users', {
    headers: { ...internalApiHeaders, 'X-Registration-Origin': '192.0.2.210' },
    data: { email, password },
  });
  expect(registered.status()).toBe(201);
  async function signIn() {
    await page.goto('/login');
    await page.getByLabel('Email', { exact: true }).fill(email);
    await page.getByLabel('Password', { exact: true }).fill(password);
    await page.getByRole('button', { name: 'Sign in', exact: true }).click();
    await expect(page).toHaveURL('/');
  }
  await signIn();
  await page.getByRole('button', { name: 'Add E2E Headphones to bag', exact: true }).click();
  await page.getByRole('button', { name: 'Shopping bag, 1 items', exact: true }).click();
  await expect(page.getByText('Bag saved to your account.', { exact: true })).toBeVisible();
  await page.reload();
  await expect(page.getByRole('button', { name: 'Shopping bag, 1 items', exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'My account', exact: true }).click();
  await page.getByRole('button', { name: 'Sign out', exact: true }).click();
  await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Shopping bag, 0 items', exact: true })).toBeVisible();
  await signIn();
  await expect(page.getByRole('button', { name: 'Shopping bag, 1 items', exact: true })).toBeVisible();
});
