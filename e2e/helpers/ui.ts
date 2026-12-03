import { Locator, Page } from '@playwright/test';

/** The currently open modal dialog. */
export const modal = (page: Page): Locator => page.locator('.modal');

/**
 * Input that follows a given <label> text.
 * The app's labels are not linked to inputs (no htmlFor/id), so getByLabel() cannot be used —
 * see the accessibility test for this known issue.
 */
export const field = (scope: Locator, label: string): Locator =>
  scope.locator('label', { hasText: label }).locator('xpath=following-sibling::input[1]');

/** Table row that contains the given text. */
export const row = (page: Page, text: string): Locator => page.locator('tbody tr', { hasText: text });
