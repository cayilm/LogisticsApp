import { defineConfig, devices } from '@playwright/test';

/**
 * Two projects:
 *  - api: fast, browser-less checks of the NestJS REST API (business rules, validation, error handling)
 *  - ui:  end-to-end checks of the React admin panel in Chromium
 *
 * The app must be running first (see README → Running the tests).
 */
import { API_URL } from './helpers/factories';
const WEB_URL = process.env.WEB_URL ?? 'http://localhost:5173';

export default defineConfig({
  testDir: './tests',
  timeout: 30_000,
  expect: { timeout: 5_000 },
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    {
      name: 'api',
      testDir: './tests/api',
      use: { baseURL: API_URL },
    },
    {
      name: 'ui',
      testDir: './tests/ui',
      use: { ...devices['Desktop Chrome'], baseURL: WEB_URL, locale: 'tr-TR' },
    },
  ],
});
