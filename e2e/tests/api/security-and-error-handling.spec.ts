import { test, expect } from '@playwright/test';
import { createCategory, createCourier, createCustomer, createOrder, createProduct, isoDate, NON_EXISTENT_ID } from '../../helpers/factories';

test.describe('Input hardening', () => {
  test('rejects unknown properties (mass-assignment protection)', async ({ request }) => {
    const res = await request.post('products', { data: { name: 'x', price: 1, id: NON_EXISTENT_ID, createdAt: '2000-01-01' } });
    expect(res.status()).toBe(400);
    expect((await res.json()).message).toEqual(
      expect.arrayContaining(['property id should not exist', 'property createdAt should not exist']),
    );
  });

  test('rejects malformed IDs before they reach the database', async ({ request }) => {
    for (const path of ['products/abc', 'customers/1 OR 1=1', 'shipments/%27']) {
      const res = await request.get(path);
      expect([400, 404], `${path} → ${res.status()}`).toContain(res.status());
    }
  });

  test('error responses never leak stack traces or SQL', async ({ request }) => {
    const res = await request.get(`products/${NON_EXISTENT_ID}`);
    const body = await res.text();
    expect(body).not.toMatch(/prisma|stack|at \w+ \(|SELECT|postgres/i);
  });
});

/**
 * Known defects found by this suite. They are marked with test.fail():
 * the suite stays green while the bug exists, and turns red as a reminder
 * once the bug is fixed (so the annotation can be removed).
 */
test.describe('Known defects', () => {
  test('GET of a non-existent product returns 404', async ({ request }) => {
    test.fail(true, 'BUG: findUniqueOrThrow error (Prisma P2025) is not mapped → 500 Internal Server Error');
    expect((await request.get(`products/${NON_EXISTENT_ID}`)).status()).toBe(404);
  });

  test('DELETE of a non-existent courier returns 404', async ({ request }) => {
    test.fail(true, 'BUG: Prisma P2025 → 500 instead of 404');
    expect((await request.delete(`couriers/${NON_EXISTENT_ID}`)).status()).toBe(404);
  });

  test('duplicate customer category name returns 409 Conflict', async ({ request }) => {
    test.fail(true, 'BUG: unique-constraint violation (Prisma P2002) → 500 instead of 409');
    const { name } = await createCategory(request);
    expect((await request.post('customer-categories', { data: { name } })).status()).toBe(409);
  });

  test('deleting a product that is used in an order returns 409 with a clear message', async ({ request }) => {
    test.fail(true, 'BUG: foreign-key violation (Prisma P2003) → 500. Data is protected, but the user gets no explanation');
    const product = await createProduct(request);
    await createOrder(request, { productId: product.id });
    expect((await request.delete(`products/${product.id}`)).status()).toBe(409);
  });

  test('order for a non-existent customer is rejected with 4xx', async ({ request }) => {
    test.fail(true, 'BUG: foreign-key violation → 500 instead of 400/404');
    const product = await createProduct(request);
    const res = await request.post('orders', {
      data: { customerId: NON_EXISTENT_ID, orderDate: isoDate(), items: [{ productId: product.id, quantity: 1 }] },
    });
    expect(res.status()).toBeLessThan(500);
  });

  test('order without any items is rejected', async ({ request }) => {
    test.fail(true, 'BUG: items has no @ArrayMinSize(1) → empty orders are accepted (201)');
    const customer = await createCustomer(request);
    const res = await request.post('orders', { data: { customerId: customer.id, orderDate: isoDate(), items: [] } });
    expect(res.status()).toBe(400);
  });

  test('stats endpoint rejects an invalid date with 400', async ({ request }) => {
    test.fail(true, 'BUG: stats query params are not validated → new Date("abc") → 500');
    expect((await request.get('stats/summary', { params: { start: 'abc' } })).status()).toBe(400);
  });

  test('courier name is stored as plain text (no HTML) – XSS hardening', async ({ request }) => {
    test.fail(true, 'RISK: HTML is stored as-is. React escapes it in the UI, but PDF exports / future consumers may not');
    const courier = await createCourier(request, { fullName: '<img src=x onerror=alert(1)>' });
    expect(courier.fullName).not.toContain('<');
  });
});
