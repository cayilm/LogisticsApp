import { APIRequestContext, expect } from '@playwright/test';

/**
 * Test-data builders. Every test creates its own data with a unique name,
 * so tests are independent, can run in parallel and never rely on seed data.
 */

export const NON_EXISTENT_ID = '00000000-0000-4000-8000-000000000000';

export function uniqueName(prefix: string): string {
  return `e2e ${prefix} ${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
}

/** Returns a date as YYYY-MM-DD, offset by `days` from today. */
export function isoDate(days = 0): string {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

async function post<T>(api: APIRequestContext, path: string, data: object): Promise<T> {
  const res = await api.post(path, { data });
  expect(res.status(), `POST ${path} → ${await res.text()}`).toBe(201);
  return res.json() as Promise<T>;
}

export interface Product { id: string; name: string; price: string; info: { label: string; value: string }[] }
export interface Customer { id: string; name: string; categoryId: string | null }
export interface Courier { id: string; fullName: string; phone: string; vehiclePlate: string | null }
export interface OrderItem {
  id: string; productId: string; quantity: number; unitPrice: string;
  deliveredQuantity: number | null; returnedQuantity: number | null; feedbackNote: string | null;
}
export interface Order { id: string; status: 'PENDING' | 'IN_SHIPMENT' | 'DELIVERED'; vatRate: string; items: OrderItem[] }
export interface Shipment {
  id: string; status: 'DRAFT' | 'REPORT_CREATED' | 'STARTED' | 'COMPLETED';
  orders: { orderId: string; sequence: number; order: Order }[];
}

export const createProduct = (api: APIRequestContext, overrides: Partial<{ name: string; price: number; info: object[] }> = {}) =>
  post<Product>(api, 'products', { name: uniqueName('product'), price: 10, ...overrides });

export const createCustomer = (api: APIRequestContext, overrides: object = {}) =>
  post<Customer>(api, 'customers', { name: uniqueName('customer'), ...overrides });

export const createCategory = (api: APIRequestContext, name = uniqueName('category')) =>
  post<{ id: string; name: string }>(api, 'customer-categories', { name });

export const createCourier = (api: APIRequestContext, overrides: object = {}) =>
  post<Courier>(api, 'couriers', { fullName: uniqueName('courier'), phone: '+31 6 1234 5678', ...overrides });

/** Creates a customer + product (unless given) and an order with one line item. */
export async function createOrder(
  api: APIRequestContext,
  opts: { customerId?: string; productId?: string; quantity?: number; orderDate?: string; vatRate?: number } = {},
): Promise<Order> {
  const customerId = opts.customerId ?? (await createCustomer(api)).id;
  const productId = opts.productId ?? (await createProduct(api)).id;
  return post<Order>(api, 'orders', {
    customerId,
    orderDate: opts.orderDate ?? isoDate(),
    ...(opts.vatRate !== undefined ? { vatRate: opts.vatRate } : {}),
    items: [{ productId, quantity: opts.quantity ?? 3 }],
  });
}

/** Creates a DRAFT shipment for the given orders (new courier unless given). */
export async function createShipment(
  api: APIRequestContext,
  orderIds: string[],
  courierId?: string,
): Promise<Shipment> {
  const courier = courierId ?? (await createCourier(api)).id;
  return post<Shipment>(api, 'shipments', {
    courierId: courier,
    shipmentDate: isoDate(1),
    dateRangeStart: isoDate(-7),
    dateRangeEnd: isoDate(7),
    orders: orderIds.map((orderId, i) => ({ orderId, sequence: i + 1 })),
  });
}

export async function getOrder(api: APIRequestContext, id: string): Promise<Order> {
  const res = await api.get(`orders/${id}`);
  expect(res.ok()).toBeTruthy();
  return res.json();
}

/** Standalone API client for UI tests (their own baseURL points at the web app). */
export const API_URL = (process.env.API_URL ?? 'http://localhost:3000/api/v1/').replace(/\/?$/, '/');
