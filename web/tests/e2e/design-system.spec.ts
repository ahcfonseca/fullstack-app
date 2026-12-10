import { expect, test } from '@playwright/test';

test('displays button variants and states in the design system catalog', async ({ page }) => {
  await page.goto('/design-system');

  await expect(page.getByRole('heading', {
    name: 'Design system',
    exact: true,
    level: 1,
  })).toBeVisible();

  for (const name of ['Primary action', 'Secondary action', 'Accent action']) {
    await expect(page.getByRole('button', { name, exact: true })).toBeEnabled();
  }

  await expect(page.getByRole('button', {
    name: 'Disabled action',
    exact: true,
  })).toBeDisabled();

  await expect(page.getByRole('link', {
    name: 'Back to store',
    exact: true,
  })).toHaveAttribute('href', '/');
});

test('provides accessible labels, descriptions, and states for text fields', async ({ page }) => {
  await page.goto('/design-system');

  const email = page.getByRole('textbox', { name: 'Email address', exact: true });
  await expect(email).toHaveAccessibleDescription('Use the email associated with your account.');
  await email.fill('customer@example.com');
  await expect(email).toHaveValue('customer@example.com');

  const invalidEmail = page.getByRole('textbox', { name: 'Email with error', exact: true });
  await expect(invalidEmail).toHaveAttribute('aria-invalid', 'true');
  await expect(invalidEmail).toHaveAccessibleDescription('Enter a valid email address.');

  await expect(page.getByRole('textbox', {
    name: 'Disabled field',
    exact: true,
  })).toBeDisabled();
});

test('supports native select, checkbox, textarea, and read-only states', async ({ page }) => {
  await page.goto('/design-system');
  const category = page.getByRole('combobox', { name: 'Product category', exact: true });
  await expect(category).toHaveAccessibleDescription('Choose one category.');
  await category.selectOption('phones');
  await expect(category).toHaveValue('phones');
  await expect(page.getByRole('combobox', { name: 'Disabled category', exact: true })).toBeDisabled();
  const invalid = page.getByRole('combobox', { name: 'Category with error', exact: true });
  await expect(invalid).toHaveAttribute('aria-invalid', 'true');
  await expect(invalid).toHaveAccessibleDescription('Choose an available category.');

  const updates = page.getByRole('checkbox', { name: 'Receive product updates', exact: true });
  await updates.focus();
  await page.keyboard.press('Space');
  await expect(updates).toBeChecked();
  await expect(updates).toHaveAccessibleDescription('You can unsubscribe at any time.');
  await expect(page.getByRole('checkbox', { name: 'Unavailable preference', exact: true })).toBeDisabled();
  const description = page.getByRole('textbox', { name: 'Product description', exact: true });
  await description.fill('A reusable description.');
  await expect(description).toHaveValue('A reusable description.');
  await expect(page.getByRole('textbox', { name: 'Read-only field', exact: true })).not.toBeEditable();
});

test('contains dialog focus and restores the trigger after Escape and Close', async ({ page }) => {
  await page.goto('/design-system');
  const trigger = page.getByRole('button', { name: 'Open example dialog', exact: true });
  const dialog = page.getByRole('dialog', { name: 'Example dialog', exact: true });
  await trigger.click();
  await expect(dialog).toBeVisible();
  await expect(dialog).toHaveAccessibleDescription('Review the information before continuing.');
  const close = dialog.getByRole('button', { name: 'Close Example dialog', exact: true });
  await expect(close).toBeFocused();
  await page.keyboard.press('Shift+Tab');
  await expect(dialog.getByRole('textbox', { name: 'Dialog note', exact: true })).toBeFocused();
  await page.keyboard.press('Tab');
  await expect(close).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(dialog).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await page.keyboard.press('Enter');
  await close.click();
  await expect(trigger).toBeFocused();
});

test('supports tab selection with arrows, Home, and End', async ({ page }) => {
  await page.goto('/design-system');
  const details = page.getByRole('tab', { name: 'Details', exact: true });
  const delivery = page.getByRole('tab', { name: 'Delivery', exact: true });
  const returns = page.getByRole('tab', { name: 'Returns', exact: true });
  await details.focus();
  await page.keyboard.press('ArrowRight');
  await expect(delivery).toBeFocused();
  await expect(delivery).toHaveAttribute('aria-selected', 'true');
  await expect(details).toHaveAttribute('tabindex', '-1');
  await expect(page.getByRole('tabpanel', { name: 'Delivery', exact: true })).toContainText('Free shipping');
  await expect(page.getByRole('tabpanel', { name: 'Details', exact: true })).not.toBeVisible();
  await page.keyboard.press('End');
  await expect(returns).toBeFocused();
  await page.keyboard.press('ArrowRight');
  await expect(details).toBeFocused();
  await page.keyboard.press('ArrowLeft');
  await expect(returns).toBeFocused();
  await page.keyboard.press('Home');
  await expect(details).toBeFocused();
});

test('opens navigation with the keyboard and closes on Escape and outside click', async ({ page }) => {
  await page.goto('/design-system');
  const trigger = page.locator('summary').filter({ hasText: 'Catalog navigation' });
  const navigation = page.getByRole('navigation', { name: 'Catalog navigation', exact: true });
  await trigger.focus();
  await page.keyboard.press('Enter');
  await expect(navigation).toBeVisible();
  await page.keyboard.press('Tab');
  await expect(navigation.getByRole('link', { name: 'Button examples', exact: true })).toBeFocused();
  await page.keyboard.press('Escape');
  await expect(navigation).not.toBeVisible();
  await expect(trigger).toBeFocused();
  await trigger.click();
  await page.getByRole('heading', { name: 'Overlays', exact: true }).click();
  await expect(navigation).not.toBeVisible();
});

test('exposes table headers, pagination, and feedback semantics', async ({ page }) => {
  await page.goto('/design-system');
  const table = page.getByRole('table', { name: 'Example inventory', exact: true });
  await expect(table.getByRole('columnheader')).toHaveCount(3);
  await expect(table.getByRole('rowheader', { name: 'Studio One', exact: true })).toBeVisible();
  const pagination = page.getByRole('navigation', { name: 'Example pagination', exact: true });
  await expect(pagination.getByRole('link', { name: 'Previous page', exact: true })).toHaveAttribute('href', '/design-system?page=1');
  await expect(pagination.getByRole('link', { name: 'Next page', exact: true })).toHaveAttribute('href', '/design-system?page=3');
  await expect(pagination.locator('[aria-current="page"]')).toHaveText('Page 2');
  await expect(page.getByRole('alert').filter({ hasText: 'We could not save your changes.' })).toBeVisible();
  await expect(page.getByRole('status').filter({ hasText: 'Your profile has been saved.' })).toBeVisible();
});

test('fits a mobile viewport and honors reduced motion', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await page.goto('/design-system');
  const main = page.getByRole('main');
  await expect(main.getByRole('heading', { name: 'Design system', exact: true })).toBeVisible();
  const fits = await main.evaluate((element) => element.scrollWidth <= document.documentElement.clientWidth);
  expect(fits).toBe(true);
  const loading = page.getByRole('status').filter({ hasText: 'Loading example content...' });
  const skeleton = loading.locator('[aria-hidden="true"]').first();
  await expect(skeleton).toHaveCSS('animation-name', 'none');
  const field = main.getByRole('textbox', { name: 'Email address', exact: true });
  await field.focus();
  await expect(field).toBeFocused();
  await expect(field).toHaveCSS('outline-style', 'solid');
});

test('preserves native select appearance in forced-colors mode', async ({ page }) => {
  await page.emulateMedia({ forcedColors: 'active' });
  await page.goto('/design-system');
  const category = page.getByRole('combobox', { name: 'Product category', exact: true });
  await expect(category).toHaveCSS('appearance', 'auto');
  await category.selectOption('phones');
  await expect(category).toHaveValue('phones');
});
