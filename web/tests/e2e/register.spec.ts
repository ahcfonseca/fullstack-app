import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';

test('registers a customer from the sign-in page and signs in', async ({ page }) => {
  const email = `registration-${randomUUID()}@example.com`;
  const password = 'E2ERegistrationPassword123!';

  await page.goto('/login');
  await page.getByRole('link', { name: /Create account/ }).click();

  await expect(page).toHaveURL('/register');
  await expect(page.getByRole('heading', {
    name: 'Create your account.',
    exact: true,
  })).toBeVisible();

  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Create account', exact: true }).click();

  await expect(page).toHaveURL('/login');
  await page.getByLabel('Email', { exact: true }).fill(email);
  await page.getByLabel('Password', { exact: true }).fill(password);
  await page.getByRole('button', { name: 'Sign in', exact: true }).click();

  await expect(page).toHaveURL('/');
  await page.getByRole('button', { name: 'My account', exact: true }).click();

  const accountMenu = page.getByRole('dialog', {
    name: 'My account',
    exact: true,
  });
  await expect(accountMenu).toBeVisible();
  await expect(accountMenu.getByText(email, { exact: true })).toBeVisible();
  await expect(accountMenu.getByText('Customer', { exact: true })).toBeVisible();
});
