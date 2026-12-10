import { expect, test } from '@playwright/test';
import { expectAccessible } from '../support/accessibility';

for (const viewport of [{ width: 1440, height: 900 }, { width: 390, height: 844 }]) {
    test.describe(`Accessibility at ${viewport.width}px`, () => {
        test.use({ viewport });

        for (const route of ['/design-system', '/login', '/register']) {
            test(`checks ${route} for automatically detectable accessibility violations`, async ({ page }, testInfo) => {
                await page.goto(route);
                await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
                await expectAccessible(page, testInfo);
            });
        }
    });
}

test('checks the open catalog dialog for accessibility violations', async ({ page }, testInfo) => {
    await page.goto('/design-system');
    await page.getByRole('button', { name: 'Open example dialog', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Example dialog', exact: true })).toBeVisible();
    await expectAccessible(page, testInfo);
});
