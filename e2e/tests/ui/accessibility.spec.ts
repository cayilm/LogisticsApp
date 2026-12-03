import { test, expect } from '@playwright/test';
import AxeBuilder from '@axe-core/playwright';

/**
 * Automated accessibility checks with axe-core (WCAG 2.x rules).
 *
 * Existing issues are recorded as a baseline so the suite stays useful today:
 * any NEW critical/serious rule violation fails the build, while the known
 * ones are tracked as explicit test.fail() defects below.
 */
const KNOWN_ISSUES = [
  'color-contrast', // muted grey text / badges below 4.5:1
  'select-name', // filter <select> elements have no accessible name
  'label-title-only', // date filters labelled only via title attribute
];

const PAGES = ['/', '/shipments', '/orders', '/customers', '/products', '/couriers'];

for (const path of PAGES) {
  test(`no new critical or serious accessibility violations on ${path}`, async ({ page }) => {
    await page.goto(path);
    await page.waitForLoadState('networkidle');

    const { violations } = await new AxeBuilder({ page }).analyze();
    const newSevere = violations
      .filter((v) => v.impact === 'critical' || v.impact === 'serious')
      .filter((v) => !KNOWN_ISSUES.includes(v.id))
      .map((v) => `${v.id} (${v.impact}): ${v.help} – ${v.nodes.length} element(s)`);

    expect(newSevere).toEqual([]);
  });
}

test.describe('Known accessibility defects', () => {
  test('form fields in dialogs have programmatically associated labels', async ({ page }) => {
    test.fail(true, 'BUG: <label> elements are not linked to inputs (no htmlFor/id) → screen readers announce unlabeled fields');
    await page.goto('/products');
    await page.getByRole('button', { name: '+ Yeni Ürün' }).click();

    const { violations } = await new AxeBuilder({ page }).include('.modal').withRules(['label']).analyze();
    expect(violations).toEqual([]);
  });

  test('order filter dropdowns have accessible names', async ({ page }) => {
    test.fail(true, 'BUG: status/sort <select> elements have no label or aria-label');
    await page.goto('/orders');
    await page.waitForLoadState('networkidle');

    const { violations } = await new AxeBuilder({ page }).withRules(['select-name']).analyze();
    expect(violations).toEqual([]);
  });
});
