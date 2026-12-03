import { test, expect } from '@playwright/test';
import { API_URL, createOrder, createShipment, getOrder } from '../../helpers/factories';

/**
 * Test data is created through the API (fast, deterministic),
 * then the state transitions are driven through the UI the way a user would.
 */
test('dispatcher moves a shipment from draft to delivered in the UI', async ({ page, playwright }) => {
  const request = await playwright.request.newContext({ baseURL: API_URL });
  const order = await createOrder(request, { quantity: 6 });
  const shipment = await createShipment(request, [order.id]);

  await page.goto(`/shipments/${shipment.id}`);
  const status = page.locator('.badge').first();
  await expect(status).toHaveText('Taslak');

  await page.getByRole('button', { name: 'Sevkiyat Raporu Oluştur' }).click();
  await expect(status).toHaveText('Rapor Oluşturuldu');

  await page.getByRole('button', { name: 'Sevkiyatı Başlat (kilitler)' }).click();
  await expect(status).toHaveText('Sevkiyat Başladı');
  await expect(page.getByText('Sevkiyat başladı; düzenlenemez.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Düzenle' })).toHaveCount(0);

  await page.getByRole('button', { name: 'Teslim Edildi Olarak İşaretle' }).click();
  await page.getByRole('button', { name: 'Onayla ve Teslim Et' }).click();
  await expect(status).toHaveText('Teslim Edildi');

  expect((await getOrder(request, order.id)).status).toBe('DELIVERED');
  await request.dispose();
});
