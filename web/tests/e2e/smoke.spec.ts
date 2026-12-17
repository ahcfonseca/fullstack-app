import { expect, test } from '@playwright/test';

test('displays the sign-in page', async ({ page }) => {
  await page.goto('/login');

  await expect(page.getByRole('heading', { name: 'Welcome back.' })).toBeVisible();
  await expect(page.getByLabel('Email', { exact: true })).toBeVisible();
  await expect(page.getByLabel('Password', { exact: true })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Sign in', exact: true })).toBeEnabled();
});

test('animates the navigation underline from the left', async ({ page }) => {
  await page.emulateMedia({ reducedMotion: 'no-preference' });
  await page.goto('/');
  const link = page.getByRole('navigation', { name: 'Main navigation' }).getByText('Discover');
  const line = () => link.evaluate(element => {
    const style = getComputedStyle(element, '::after');
    return [style.height, style.transformOrigin.split(' ')[0], style.transitionDuration, new DOMMatrix(style.transform).a];
  });
  await expect.poll(line).toEqual(['1px', '0px', '0.22s', 0]);
  await link.hover();
  await expect.poll(line).toEqual(['1px', '0px', '0.22s', 1]);
});
