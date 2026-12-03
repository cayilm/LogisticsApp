import { test, expect } from '@playwright/test';
import { createProduct, uniqueName } from '../../helpers/factories';

test.describe('Products API', () => {
  test('creates, reads, updates and deletes a product', async ({ request }) => {
    const name = uniqueName('product');
    const created = await createProduct(request, {
      name,
      price: 12.5,
      info: [{ label: 'Raf Ömrü', value: '12 ay' }],
    });
    expect(created).toMatchObject({ name, price: '12.5', info: [{ label: 'Raf Ömrü', value: '12 ay' }] });

    const read = await request.get(`products/${created.id}`);
    expect(read.status()).toBe(200);
    expect((await read.json()).name).toBe(name);

    const updated = await request.patch(`products/${created.id}`, { data: { name, price: 15 } });
    expect(updated.status()).toBe(200);
    expect((await updated.json()).price).toBe('15');

    const deleted = await request.delete(`products/${created.id}`);
    expect(deleted.status()).toBe(200);
  });

  test('search (q) is case-insensitive and returns pagination metadata', async ({ request }) => {
    const product = await createProduct(request);
    const res = await request.get('products', { params: { q: product.name.toUpperCase(), limit: 5 } });
    expect(res.status()).toBe(200);
    const body = await res.json();
    expect(body.data.map((p: { id: string }) => p.id)).toContain(product.id);
    expect(body.meta).toMatchObject({ page: 1, limit: 5, total: 1, totalPages: 1 });
  });

  test.describe('validation', () => {
    test('rejects missing name and negative price with readable messages', async ({ request }) => {
      const res = await request.post('products', { data: { name: '', price: -1 } });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toEqual(
        expect.arrayContaining(['Ürün adı zorunludur.', 'Fiyat negatif olamaz.']),
      );
    });

    test('rejects more than 2 decimal places in price', async ({ request }) => {
      const res = await request.post('products', { data: { name: uniqueName('p'), price: 1.999 } });
      expect(res.status()).toBe(400);
    });

    test('rejects duplicate product-info labels (case-insensitive, Turkish locale)', async ({ request }) => {
      const res = await request.post('products', {
        data: {
          name: uniqueName('p'),
          price: 1,
          info: [
            { label: 'İçerik', value: 'a' },
            { label: 'içerik ', value: 'b' },
          ],
        },
      });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toBe('Aynı etiket birden fazla kez girilemez.');
    });

    test('rejects page size above the 500 limit', async ({ request }) => {
      const res = await request.get('products', { params: { limit: 1000 } });
      expect(res.status()).toBe(400);
    });
  });
});
