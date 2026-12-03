import { test, expect } from '@playwright/test';
import { createCategory, createCourier, createCustomer, createOrder, uniqueName } from '../../helpers/factories';

test.describe('Customers API', () => {
  test('filters customers by category', async ({ request }) => {
    const category = await createCategory(request);
    const inCategory = await createCustomer(request, { categoryId: category.id });
    const other = await createCustomer(request);

    const res = await request.get('customers', { params: { categoryId: category.id } });
    expect(res.status()).toBe(200);
    const ids = (await res.json()).data.map((c: { id: string }) => c.id);
    expect(ids).toEqual([inCategory.id]);
    expect(ids).not.toContain(other.id);
  });

  test('lists a customer’s past orders', async ({ request }) => {
    const customer = await createCustomer(request);
    const order = await createOrder(request, { customerId: customer.id });

    const res = await request.get(`customers/${customer.id}/orders`);
    expect(res.status()).toBe(200);
    expect((await res.json()).map((o: { id: string }) => o.id)).toEqual([order.id]);
  });

  test('rejects invalid coordinates', async ({ request }) => {
    const res = await request.post('customers', {
      data: { name: uniqueName('customer'), latitude: 95, longitude: 200 },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).message).toEqual(expect.arrayContaining(['Geçersiz enlem.', 'Geçersiz boylam.']));
  });
});

test.describe('Couriers API', () => {
  test('finds a courier by vehicle plate', async ({ request }) => {
    const plate = `34 E2E ${Math.floor(Math.random() * 900 + 100)}`;
    const courier = await createCourier(request, { vehiclePlate: plate });

    const res = await request.get('couriers', { params: { q: plate.toLowerCase() } });
    expect((await res.json()).data.map((c: { id: string }) => c.id)).toContain(courier.id);
  });

  test('requires a phone number and a valid email', async ({ request }) => {
    const res = await request.post('couriers', {
      data: { fullName: uniqueName('courier'), phone: '', email: 'not-an-email' },
    });
    expect(res.status()).toBe(400);
    expect((await res.json()).message).toEqual(
      expect.arrayContaining(['Telefon zorunludur.', 'Geçerli bir email giriniz.']),
    );
  });
});
