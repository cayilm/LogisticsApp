import { test, expect } from '@playwright/test';
import { createOrder, createShipment, getOrder, isoDate } from '../../helpers/factories';

/**
 * Highest-risk area of the app: the shipment state machine
 *   DRAFT → REPORT_CREATED → STARTED → COMPLETED
 * and its side effects on linked orders (PENDING → IN_SHIPMENT → DELIVERED).
 */
test.describe('Shipment lifecycle', () => {
  test('happy path: draft → report → start → deliver updates shipment and all orders', async ({ request }) => {
    const orderA = await createOrder(request, { quantity: 5 });
    const orderB = await createOrder(request, { quantity: 2 });
    const shipment = await createShipment(request, [orderA.id, orderB.id]);
    expect(shipment.status).toBe('DRAFT');
    expect(shipment.orders.map((o) => o.sequence)).toEqual([1, 2]);

    await test.step('create report → orders go to IN_SHIPMENT', async () => {
      const res = await request.post(`shipments/${shipment.id}/report`);
      expect(res.status()).toBe(201);
      expect((await res.json()).status).toBe('REPORT_CREATED');
      expect((await getOrder(request, orderA.id)).status).toBe('IN_SHIPMENT');
      expect((await getOrder(request, orderB.id)).status).toBe('IN_SHIPMENT');
    });

    await test.step('start → shipment is locked', async () => {
      const res = await request.post(`shipments/${shipment.id}/start`);
      expect((await res.json()).status).toBe('STARTED');
    });

    await test.step('deliver with feedback → COMPLETED, orders DELIVERED, feedback stored', async () => {
      const itemId = orderA.items[0].id;
      const res = await request.post(`shipments/${shipment.id}/deliver`, {
        data: { feedback: [{ itemId, deliveredQuantity: 4, returnedQuantity: 1, feedbackNote: 'One box damaged' }] },
      });
      expect(res.status()).toBe(201);
      expect((await res.json()).status).toBe('COMPLETED');

      const deliveredA = await getOrder(request, orderA.id);
      expect(deliveredA.status).toBe('DELIVERED');
      expect(deliveredA.items[0]).toMatchObject({ deliveredQuantity: 4, returnedQuantity: 1, feedbackNote: 'One box damaged' });
      expect((await getOrder(request, orderB.id)).status).toBe('DELIVERED');
    });
  });

  test('undoing a report returns orders to PENDING', async ({ request }) => {
    const order = await createOrder(request);
    const shipment = await createShipment(request, [order.id]);
    await request.post(`shipments/${shipment.id}/report`);

    const res = await request.post(`shipments/${shipment.id}/unreport`);
    expect((await res.json()).status).toBe('DRAFT');
    expect((await getOrder(request, order.id)).status).toBe('PENDING');
  });

  test('deleting a shipment with a report releases its orders', async ({ request }) => {
    const order = await createOrder(request);
    const shipment = await createShipment(request, [order.id]);
    await request.post(`shipments/${shipment.id}/report`);

    expect((await request.delete(`shipments/${shipment.id}`)).status()).toBe(200);
    expect((await getOrder(request, order.id)).status).toBe('PENDING');
  });

  test.describe('invalid transitions are rejected with 409', () => {
    test('cannot start a shipment without a report', async ({ request }) => {
      const shipment = await createShipment(request, [(await createOrder(request)).id]);
      const res = await request.post(`shipments/${shipment.id}/start`);
      expect(res.status()).toBe(409);
      expect((await res.json()).message).toBe('Sevkiyatı başlatmak için önce rapor oluşturulmalıdır.');
    });

    test('cannot deliver a draft shipment', async ({ request }) => {
      const shipment = await createShipment(request, [(await createOrder(request)).id]);
      expect((await request.post(`shipments/${shipment.id}/deliver`, { data: {} })).status()).toBe(409);
    });

    test('a started shipment can no longer be edited, deleted or un-reported', async ({ request }) => {
      const order = await createOrder(request);
      const shipment = await createShipment(request, [order.id]);
      await request.post(`shipments/${shipment.id}/report`);
      await request.post(`shipments/${shipment.id}/start`);

      const edit = await request.patch(`shipments/${shipment.id}`, {
        data: {
          courierId: (await (await request.get(`shipments/${shipment.id}`)).json()).courierId,
          shipmentDate: isoDate(2), dateRangeStart: isoDate(-7), dateRangeEnd: isoDate(7),
          orders: [{ orderId: order.id, sequence: 1 }],
        },
      });
      expect(edit.status()).toBe(409);
      expect((await request.delete(`shipments/${shipment.id}`)).status()).toBe(409);
      expect((await request.post(`shipments/${shipment.id}/unreport`)).status()).toBe(409);
    });

    test('a completed shipment cannot be delivered twice', async ({ request }) => {
      const shipment = await createShipment(request, [(await createOrder(request)).id]);
      await request.post(`shipments/${shipment.id}/report`);
      await request.post(`shipments/${shipment.id}/deliver`, { data: {} });
      expect((await request.post(`shipments/${shipment.id}/deliver`, { data: {} })).status()).toBe(409);
    });
  });

  test.describe('order locking while in a shipment', () => {
    test('an order in shipment cannot be edited or deleted', async ({ request }) => {
      const order = await createOrder(request);
      const shipment = await createShipment(request, [order.id]);
      await request.post(`shipments/${shipment.id}/report`);

      const full = await getOrder(request, order.id);
      const edit = await request.patch(`orders/${order.id}`, {
        data: {
          customerId: (full as unknown as { customerId: string }).customerId,
          orderDate: isoDate(),
          items: [{ productId: full.items[0].productId, quantity: 99 }],
        },
      });
      expect(edit.status()).toBe(409);
      expect((await edit.json()).message).toBe('Sevkiyata çıkmış sipariş düzenlenemez.');

      const del = await request.delete(`orders/${order.id}`);
      expect(del.status()).toBe(409);
      expect((await del.json()).message).toBe('Sevkiyata çıkmış sipariş silinemez.');
    });

    test('an order can belong to only one shipment and disappears from available orders', async ({ request }) => {
      const order = await createOrder(request);
      await createShipment(request, [order.id]);

      const second = await request.post('shipments', {
        data: {
          courierId: (await (await request.post('couriers', { data: { fullName: 'e2e second courier', phone: '1' } })).json()).id,
          shipmentDate: isoDate(1), dateRangeStart: isoDate(-7), dateRangeEnd: isoDate(7),
          orders: [{ orderId: order.id, sequence: 1 }],
        },
      });
      expect(second.status()).toBe(409);
      expect((await second.json()).message).toBe('Bir sipariş yalnızca tek sevkiyatta olabilir.');

      const available = await request.get('shipments/available-orders', {
        params: { start: isoDate(-7), end: isoDate(7) },
      });
      expect((await available.json()).map((o: { id: string }) => o.id)).not.toContain(order.id);
    });
  });

  test('shipment list PDF export is a valid PDF', async ({ request }) => {
    const shipment = await createShipment(request, [(await createOrder(request)).id]);
    const res = await request.get(`shipments/${shipment.id}/export.pdf`);
    expect(res.status()).toBe(200);
    expect(res.headers()['content-type']).toBe('application/pdf');
    expect((await res.body()).subarray(0, 5).toString()).toBe('%PDF-');
  });
});
