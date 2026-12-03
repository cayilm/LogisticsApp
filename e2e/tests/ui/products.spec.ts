import { test, expect } from '@playwright/test';
import { uniqueName } from '../../helpers/factories';
import { field, modal, row } from '../../helpers/ui';

test.describe('Product form', () => {
  test.beforeEach(async ({ page }) => {
    await page.goto('/products');
    await page.getByRole('button', { name: '+ Yeni Ürün' }).click();
  });

  test('duplicate info labels are blocked on the client', async ({ page }) => {
    const dialog = modal(page);
    await field(dialog, 'Ürün Adı').fill(uniqueName('UI product'));
    await field(dialog, 'Fiyat').fill('9.90');

    await dialog.getByRole('button', { name: '+ Etiket Ekle' }).click();
    await dialog.getByRole('button', { name: '+ Etiket Ekle' }).click();
    const labels = dialog.getByPlaceholder('Etiket (örn. Raf Ömrü)');
    await labels.nth(0).fill('Raf Ömrü');
    await labels.nth(1).fill('raf ömrü');

    await expect(dialog.getByText('Aynı etiket birden fazla kez girilemez.')).toBeVisible();
    await expect(dialog.getByRole('button', { name: 'Kaydet' })).toBeDisabled();

    await labels.nth(1).fill('Menşei');
    await expect(dialog.getByRole('button', { name: 'Kaydet' })).toBeEnabled();
  });

  test('server-side validation message is shown for a negative price', async ({ page }) => {
    const dialog = modal(page);
    await field(dialog, 'Ürün Adı').fill(uniqueName('UI product'));
    await field(dialog, 'Fiyat').fill('-5');
    await dialog.getByRole('button', { name: 'Kaydet' }).click();
    await expect(dialog.locator('.error')).toHaveText('Fiyat negatif olamaz.');
  });

  test('a valid product is saved and listed', async ({ page }) => {
    const name = uniqueName('UI product');
    const dialog = modal(page);
    await field(dialog, 'Ürün Adı').fill(name);
    await field(dialog, 'Fiyat').fill('12.50');
    await dialog.getByRole('button', { name: 'Kaydet' }).click();
    await expect(dialog).toBeHidden();
    await page.getByPlaceholder('Ürün ara…').fill(name);
    await expect(row(page, name)).toBeVisible();
  });
});
