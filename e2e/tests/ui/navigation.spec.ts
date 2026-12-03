import { test, expect } from '@playwright/test';

const PAGES = [
  { link: 'Genel Özet', path: '/', heading: 'Genel Özet' },
  { link: 'Sevkiyatlar', path: '/shipments', heading: 'Sevkiyatlar' },
  { link: 'Siparişler', path: '/orders', heading: 'Siparişler' },
  { link: 'Müşteriler', path: '/customers', heading: 'Müşteriler' },
  { link: 'Ürünler', path: '/products', heading: 'Ürünler' },
  { link: 'Kuryeler', path: '/couriers', heading: 'Kuryeler' },
];

test('every sidebar page loads without console errors', async ({ page }) => {
  const errors: string[] = [];
  page.on('console', (msg) => msg.type() === 'error' && errors.push(msg.text()));
  page.on('pageerror', (err) => errors.push(err.message));

  await page.goto('/');
  for (const p of PAGES) {
    await page.getByRole('navigation').getByRole('link', { name: p.link }).click();
    await expect(page).toHaveURL(p.path);
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(p.heading);
  }
  expect(errors).toEqual([]);
});
