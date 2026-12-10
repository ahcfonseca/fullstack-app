import AxeBuilder from '@axe-core/playwright';
import { expect, type Page, type TestInfo } from '@playwright/test';

export async function expectAccessible(page: Page, testInfo: TestInfo) {
    await page.evaluate(async () => { await document.fonts.ready; });

    const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
        .analyze();

    await testInfo.attach('accessibility-results', {
        body: JSON.stringify({ violations: results.violations, incomplete: results.incomplete }, null, 2),
        contentType: 'application/json',
    });

    const violations = results.violations.map(({ id, impact, help, helpUrl, nodes }) => ({
        id,
        impact,
        help,
        helpUrl,
        elements: nodes.map(({ target, failureSummary }) => ({ target, failureSummary })),
    }));

    expect(violations, 'Expected no automatically detectable WCAG A/AA violations.').toEqual([]);
}
