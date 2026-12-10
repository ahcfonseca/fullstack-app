import { randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { internalApiHeaders } from '../support/api-config';

test('isolates profiles and saved bags when switching accounts in the same browser', async ({ page, request }) => {
    const suffix = randomUUID();
    const firstEmail = `first-${suffix}@example.com`;
    const secondEmail = `second-${suffix}@example.com`;
    const password = 'AccountIsolationPassword123!';

    for (const email of [firstEmail, secondEmail]) {
        const response = await request.post('http://127.0.0.1:3101/users', {
            headers: { ...internalApiHeaders, 'X-Registration-Origin': '192.0.2.211' },
            data: { email, password },
        });
        expect(response.status()).toBe(201);
    }

    async function signIn(email: string) {
        await page.getByRole('link', { name: 'Sign in', exact: true }).click();
        await page.getByLabel('Email', { exact: true }).fill(email);
        await page.getByLabel('Password', { exact: true }).fill(password);
        await page.getByRole('button', { name: 'Sign in', exact: true }).click();
        await expect(page).toHaveURL('/');
    }

    async function closeBag() {
        const bag = page.getByRole('dialog', { name: 'Your bag', exact: true });
        await bag.getByRole('button', { name: 'Close shopping bag', exact: true }).click();
        await expect(bag).not.toBeVisible();
    }

    async function openProfile() {
        await page.getByRole('button', { name: 'My account', exact: true }).click();
        await page.getByRole('dialog', { name: 'My account', exact: true })
            .getByRole('link', { name: /My profile/ }).click();
        await expect(page).toHaveURL('/account');
    }

    async function signOutFromProfile() {
        await page.getByRole('link', { name: 'Store', exact: true }).click();
        await expect(page).toHaveURL('/');
        await page.getByRole('button', { name: 'My account', exact: true }).click();
        await page.getByRole('button', { name: 'Sign out', exact: true }).click();
        await expect(page.getByRole('link', { name: 'Sign in', exact: true })).toBeVisible();
        await expect(page.getByRole('button', { name: 'Shopping bag, 0 items', exact: true })).toBeVisible();
    }

    await page.goto('/');
    await signIn(firstEmail);
    await page.getByRole('button', { name: 'Add E2E Headphones to bag', exact: true }).click();
    await page.getByRole('button', { name: 'Shopping bag, 1 items', exact: true }).click();
    await expect(page.getByText('Bag saved to your account.', { exact: true })).toBeVisible();
    await closeBag();

    await openProfile();
    await page.getByLabel('Display name', { exact: true }).fill('First account profile');
    await page.getByRole('button', { name: 'Save profile', exact: true }).click();
    await expect(page.getByText('Profile updated.', { exact: true })).toBeVisible();
    await signOutFromProfile();

    await signIn(secondEmail);
    await page.getByRole('button', { name: 'Shopping bag, 0 items', exact: true }).click();
    await expect(page.getByRole('dialog', { name: 'Your bag', exact: true })
        .getByText('Your bag is empty.', { exact: true })).toBeVisible();
    await closeBag();
    await openProfile();
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(secondEmail);
    await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('');
    await signOutFromProfile();

    await signIn(firstEmail);
    await expect(page.getByRole('button', { name: 'Shopping bag, 1 items', exact: true })).toBeVisible();
    await openProfile();
    await expect(page.getByLabel('Email', { exact: true })).toHaveValue(firstEmail);
    await expect(page.getByLabel('Display name', { exact: true })).toHaveValue('First account profile');
});
