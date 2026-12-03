import { test, expect } from '@playwright/test';
import { createCustomer, createOrder, createProduct, getOrder, isoDate } from '../../helpers/factories';

test.describe('Orders API', () => {
  test('stores a unit-price snapshot: later product price changes do not alter existing orders', async ({ request }) => {
    const product = await createProduct(request, { price: 10 });
    const order = await createOrder(request, { productId: product.id, quantity: 4 });
    expect(order.items[0].unitPrice).toBe('10');

    await request.patch(`products/${product.id}`, { data: { name: product.name, price: 25 } });

    const reloaded = await getOrder(request, order.id);
    expect(reloaded.items[0].unitPrice).toBe('10');

    const newOrder = await createOrder(request, { productId: product.id });
    expect(newOrder.items[0].unitPrice).toBe('25');
  });

  test('new orders start as PENDING with the default VAT rate', async ({ request }) => {
    const order = await createOrder(request);
    expect(order.status).toBe('PENDING');
    expect(order.vatRate).toBe('1');
  });

  test('filters by status and customer, and by order-date range', async ({ request }) => {
    const customer = await createCustomer(request);
    const inRange = await createOrder(request, { customerId: customer.id, orderDate: isoDate(-2) });
    const outOfRange = await createOrder(request, { customerId: customer.id, orderDate: isoDate(-30) });

    const res = await request.get('orders', {
      params: { customerId: customer.id, status: 'PENDING', start: isoDate(-5), end: isoDate(0) },
    });
    const ids = (await res.json()).data.map((o: { id: string }) => o.id);
    expect(ids).toEqual([inRange.id]);
    expect(ids).not.toContain(outOfRange.id);
  });

  test.describe('validation', () => {
    test('rejects quantity below 1', async ({ request }) => {
      const customer = await createCustomer(request);
      const product = await createProduct(request);
      const res = await request.post('orders', {
        data: { customerId: customer.id, orderDate: isoDate(), items: [{ productId: product.id, quantity: 0 }] },
      });
      expect(res.status()).toBe(400);
      expect((await res.json()).message).toContain('items.0.Adet en az 1 olmalıdır.');
    });

    test('rejects VAT rate above 100%', async ({ request }) => {
      const customer = await createCustomer(request);
      const res = await request.post('orders', {
        data: { customerId: customer.id, orderDate: isoDate(), vatRate: 101, items: [] },
      });
      expect(res.status()).toBe(400);
    });

    test('rejects an unknown status filter', async ({ request }) => {
      const res = await request.get('orders', { params: { status: 'LOST' } });
      expect(res.status()).toBe(400);
    });
  });

  test('order document PDF is generated', async ({ request }) => {
    const order = await createOrder(request);
    const res = await request.get(`orders/${order.id}/document.pdf`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('application/pdf');
    expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
