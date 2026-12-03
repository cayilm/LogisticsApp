import { test, expect } from '@playwright/test';
import { API_URL, createCourier, uniqueName } from '../../helpers/factories';
import { field, modal, row } from '../../helpers/ui';

test('courier can be created, found, edited and deleted from the UI', async ({ page }) => {
  const name = uniqueName('UI courier');
  const plate = `34 UI ${Math.floor(Math.random() * 900 + 100)}`;
  await page.goto('/couriers');

  await test.step('create', async () => {
    await page.getByRole('button', { name: '+ Yeni Kurye' }).click();
    const dialog = modal(page);
    const save = dialog.getByRole('button', { name: 'Kaydet' });

    await expect(save).toBeDisabled(); // required fields empty
    await field(dialog, 'Ad Soyad').fill(name);
    await expect(save).toBeDisabled(); // phone still missing
    await field(dialog, 'Telefon').fill('+31 6 1111 2222');
    await field(dialog, 'Araç Plakası').fill(plate);
    await save.click();

    await expect(dialog).toBeHidden();
    await expect(row(page, name)).toContainText(plate);
  });

  await test.step('search', async () => {
    await page.getByPlaceholder('Kurye ara…').fill(name.split(' ').pop()!);
    await expect(page.locator('tbody tr')).toHaveCount(1);
    await expect(row(page, name)).toBeVisible();
  });

  await test.step('backend validation error is shown in the form', async () => {
    await row(page, name).getByRole('button', { name: 'Düzenle' }).click();
    await field(modal(page), 'Email').fill('not-an-email');
    await modal(page).getByRole('button', { name: 'Kaydet' }).click();
    await expect(modal(page).locator('.error')).toHaveText('Geçerli bir email giriniz.');
  });

  await test.step('edit', async () => {
    await field(modal(page), 'Email').fill('courier@example.com');
    await modal(page).getByRole('button', { name: 'Kaydet' }).click();
    await expect(row(page, name)).toContainText('courier@example.com');
  });

  await test.step('delete (with confirmation)', async () => {
    page.once('dialog', (d) => d.accept());
    await row(page, name).getByRole('button', { name: 'Sil' }).click();
    await expect(row(page, name)).toHaveCount(0);
  });
});

test('courier search matches a plate typed in lower case', async ({ page, playwright }) => {
  test.fail(true, 'BUG: client-side search uses toLocaleLowerCase("tr") → "UI" becomes "uı" (dotless ı), so typing "ui" finds nothing');
  const request = await playwright.request.newContext({ baseURL: API_URL });
  const plate = `34 UI ${Math.floor(Math.random() * 9000 + 1000)}`;
  const courier = await createCourier(request, { vehiclePlate: plate });
  await request.dispose();

  await page.goto('/couriers');
  await page.getByPlaceholder('Kurye ara…').fill(plate.toLowerCase());
  await expect(row(page, courier.fullName)).toBeVisible({ timeout: 2_000 });
});
