import { OrderStatus, ShipmentStatus } from './api';

export interface Category {
  id: string;
  name: string;
}
export interface Customer {
  id: string;
  name: string;
  categoryId?: string;
  category?: Category;
  latitude?: string;
  longitude?: string;
  googlePlaceId?: string;
  addressText?: string;
  mapsUrl?: string;
}
export interface Product {
  id: string;
  name: string;
  price: string;
}
export interface OrderItem {
  id: string;
  productId: string;
  quantity: number;
  unitPrice: string; // sipariş anındaki birim fiyat (anlık görüntü)
  deliveredQuantity?: number;
  returnedQuantity?: number;
  feedbackNote?: string;
  product: Product;
}
export interface Order {
  id: string;
  customerId: string;
  customer: Customer;
  orderDate: string;
  status: OrderStatus;
  vatRate: string;
  invoiceFileId?: string;
  notes?: string;
  items: OrderItem[];
  deliveryNotes?: { id: string; fileId: string; file: { originalName?: string } }[];
}
export interface Courier {
  id: string;
  fullName: string;
  phone: string;
}
export interface ShipmentOrderRow {
  id: string;
  orderId: string;
  sequence: number;
  order: Order;
}
export interface Shipment {
  id: string;
  courierId: string;
  courier: Courier;
  shipmentDate: string;
  dateRangeStart: string;
  dateRangeEnd: string;
  status: ShipmentStatus;
  note?: string;
  routeUrl?: string;
  totalAmount?: number;
  orders: ShipmentOrderRow[];
  _count?: { orders: number };
}
