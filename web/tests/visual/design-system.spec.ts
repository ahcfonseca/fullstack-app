import { expect, test, type Page } from '@playwright/test';

async function openCatalog(page: Page) {
    await page.goto('/design-system');
    await expect(page.getByRole('heading', { name: 'Design system', exact: true, level: 1 })).toBeVisible();
    await page.evaluate(async () => {
        await document.fonts.ready;
        await Promise.all(Array.from(document.querySelectorAll('select')).map(select =>
            document.fonts.load(getComputedStyle(select).font, select.selectedOptions[0]?.textContent ?? ''),
        ));
        await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
    });
    await page.mouse.move(0, 0);
}

test('preserves the component catalog layout', async ({ page }) => {
    await openCatalog(page);
    await expect(page.getByRole('main')).toHaveScreenshot('catalog.png');
});

test('preserves the open dialog layout', async ({ page }) => {
    await openCatalog(page);
    await page.getByRole('button', { name: 'Open example dialog', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Example dialog', exact: true });
    await expect(dialog).toBeVisible();
    await page.mouse.move(0, 0);
    await expect(dialog).toHaveScreenshot('dialog.png');
});

test('preserves the catalog layout when font loading is delayed', async ({ page }) => {
    await page.route('**/*.woff2', async route => {
        const response = await route.fetch();
        await new Promise(resolve => setTimeout(resolve, 500));
        await route.fulfill({ response });
    });
    await openCatalog(page);
    await expect(page.getByRole('main')).toHaveScreenshot('catalog.png');
});
